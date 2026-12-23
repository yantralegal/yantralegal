import { NextRequest } from 'next/server';
import { getLegalPages, getBlogPosts, getFaqs, getAboutContent, getSiteSettings } from '@/lib/dataFetcher';
import { rateLimit, tooManyRequests, getClientIp } from '@/lib/rateLimit';

export const dynamic = 'force-dynamic';

// Cost/abuse guards for this public, LLM-backed endpoint.
const CHAT_RATE_LIMIT = 20; // requests
const CHAT_RATE_WINDOW_MS = 60_000; // per minute, per IP
const MAX_MESSAGE_CHARS = 2000; // cap a single user message sent to the LLM
const MAX_MESSAGES = 30; // cap conversation array length

// Gemini is primary, Groq is the fallback. Both use free tiers.
const GEMINI_MODEL = 'gemini-flash-latest';
const GROQ_MODEL = 'openai/gpt-oss-120b';

const STOP_WORDS = new Set([
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an', 'and', 'any', 'are', 'arent', 'as', 'at',
  'be', 'because', 'been', 'before', 'being', 'below', 'between', 'both', 'but', 'by', 'cant', 'cannot', 'could',
  'did', 'didnt', 'do', 'does', 'doesnt', 'doing', 'dont', 'down', 'during', 'each', 'few', 'for', 'from', 'further',
  'had', 'hadnt', 'has', 'hasnt', 'have', 'havent', 'having', 'he', 'hed', 'hell', 'hes', 'her', 'here', 'heres',
  'hers', 'herself', 'him', 'himself', 'his', 'how', 'hows', 'i', 'id', 'ill', 'im', 'ive', 'if', 'in', 'into',
  'is', 'isnt', 'it', 'its', 'itself', 'lets', 'me', 'more', 'most', 'mustnt', 'my', 'myself', 'no', 'nor', 'not',
  'of', 'off', 'on', 'once', 'only', 'or', 'other', 'ought', 'our', 'ours', 'ourselves', 'out', 'over', 'own',
  'same', 'shant', 'she', 'shed', 'shell', 'shes', 'should', 'shouldnt', 'so', 'some', 'such', 'than', 'that',
  'thats', 'the', 'their', 'theirs', 'them', 'themselves', 'then', 'there', 'theres', 'these', 'they', 'theyd',
  'theyll', 'theyre', 'theyve', 'this', 'those', 'through', 'to', 'too', 'under', 'until', 'up', 'very', 'was',
  'wasnt', 'we', 'wed', 'well', 'were', 'weve', 'werent', 'what', 'whats', 'when', 'whens', 'where', 'wheres',
  'which', 'while', 'who', 'whos', 'whom', 'why', 'whys', 'with', 'wont', 'would', 'wouldnt', 'you', 'youd',
  'youll', 'youre', 'youve', 'your', 'yours', 'yourself', 'yourselves'
]);

function extractKeywords(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, '')
    .split(/\s+/)
    .filter(word => word.length > 1 && !STOP_WORDS.has(word));
}

// Collapse whitespace and cut at a sentence boundary near the limit.
function shorten(text: string, maxChars = 320): string {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxChars) return clean;
  const slice = clean.slice(0, maxChars);
  const lastPeriod = slice.lastIndexOf('. ');
  return lastPeriod > maxChars * 0.5
    ? slice.slice(0, lastPeriod + 1)
    : slice.replace(/\s+\S*$/, '') + '…';
}

// Remove markdown asterisks so replies stay plain text (links in [..](..) are kept).
function sanitizeReply(text: string): string {
  return (text || '')
    .replace(/\*\*/g, '')
    .replace(/(^|\n)\s*\*\s+/g, '$1• ')
    .replace(/\*/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ---------------------------------------------------------------------------
// Self-calculate: evaluate a plain arithmetic expression (e.g. fee totals).
// Only math characters are ever executed, so this is safe.
// ---------------------------------------------------------------------------
function tryCalculate(message: string): string | null {
  const match = message
    .replace(/,/g, '')
    .match(/-?\d*\.?\d+(?:\s*[-+*/x%]\s*-?\d*\.?\d+)+/i);
  if (!match) return null;
  const expr = match[0].replace(/x/gi, '*');
  if (!/^[\d\s+\-*/.%()]+$/.test(expr)) return null;
  try {
    const result = Function(`"use strict"; return (${expr});`)();
    if (typeof result === 'number' && isFinite(result)) {
      const rounded = Math.round(result * 10000) / 10000;
      return `🧮 ${match[0].trim()} = ${rounded}`;
    }
  } catch {
    return null;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Curated, exact answers for the most common questions. Plain text, no asterisks.
// These run before the LLM so key questions are always fast and accurate.
// ---------------------------------------------------------------------------
const hasAny = (text: string, terms: string[]) => terms.some(t => text.includes(t));

const SERVICES_REPLY = `We help across four main areas — tap a link to learn more:

⚖️ Migration Law: /migration-law
Partner, skilled, employer-sponsored, protection, child and other visas.

👪 Family & Divorce Law: /family-law
Divorce in Australia and Nepal.

📋 Refusals & Cancellations: /appeals-and-reviews
Visa refusals, cancellations and sponsorship refusals.

🔁 Review & Appeals: /appeals-and-reviews
ART appeals and judicial review.`;

const BOOKING_REPLY = `📅 To book, visit our booking page: /contact — and choose a time that suits you. Most clients start with a fixed-fee initial consultation by phone, video, or in person by appointment. We'll confirm the details by email.`;

async function curatedReply(message: string): Promise<string | null> {
  const t = message.toLowerCase();

  if (hasAny(t, ['service', 'what do you do', 'what do you offer', 'practice area', 'areas of law', 'what can you help', 'what visa', 'types of visa', 'visa types'])) {
    return SERVICES_REPLY;
  }

  if (hasAny(t, ['fee', 'fees', 'cost', 'charge', 'how much', 'price', 'pricing'])) {
    const s = await getSiteSettings();
    return `💷 Our initial consultation is a fixed fee of ${s.consultationFee} for up to ${s.consultationDuration}. You get private, one-on-one advice with complete cost certainty. Book here: /contact`;
  }

  if (hasAny(t, ['book', 'appointment', 'schedule a', 'make a booking', 'reserve'])) {
    return BOOKING_REPLY;
  }

  if (hasAny(t, ['contact', 'email', 'phone', 'call you', 'reach you', 'whatsapp', 'your number', 'address', 'location', 'get in touch'])) {
    const s = await getSiteSettings();
    return `📞 You can reach Yantra Legal here:

Phone: ${s.phone}
Email: ${s.email}
WhatsApp: https://wa.me/${(s.whatsapp || '').replace(/\D/g, '')}

Prefer a form? Use our contact page: /contact. We assist clients Australia-wide by phone, video, or in person by appointment.`;
  }

  if (hasAny(t, ['who are you', 'who r u', 'about you', 'about yantra', 'about the firm', 'who is krishna', 'your story', 'tell me about your', 'principal solicitor', 'about us'])) {
    const about: any = await getAboutContent();
    const intro = about?.heroSubtitle || 'Yantra Legal is a dedicated migration and family law practice.';
    return `I'm the Yantra Legal virtual assistant 🤖. ${intro} Our practice is led by Principal Solicitor and Founder Krishna Giri. Learn more about us: /about`;
  }

  return null;
}

// ---------------------------------------------------------------------------
// Knowledge base: build searchable chunks, then pick the ones most relevant
// to the question so the LLM answers grounded in real site content.
// ---------------------------------------------------------------------------
type Chunk = { text: string; url?: string; source: string };

function buildChunks(
  legalPages: any[],
  faqCategories: any[],
  blogPosts: any[],
  aboutContent: any,
  settings: Record<string, string>
): Chunk[] {
  const chunks: Chunk[] = [];

  for (const cat of faqCategories || []) {
    for (const item of cat.items || []) {
      chunks.push({ text: `FAQ — ${item.q}\n${item.a}`, url: `/faqs#${cat.id}`, source: `FAQ: ${cat.shortName}` });
    }
  }

  for (const page of legalPages || []) {
    for (const section of page.sections || []) {
      chunks.push({
        text: `${page.title} — ${section.heading}\n${(section.paragraphs || []).join(' ')}`,
        url: page.url,
        source: page.title,
      });
    }
  }

  for (const blog of blogPosts || []) {
    chunks.push({
      text: `Blog — ${blog.title}\n${blog.excerpt || ''}`,
      url: `/blog/${blog.slug}`,
      source: `Blog: ${blog.title}`,
    });
  }

  if (aboutContent) {
    const aboutText = [
      aboutContent.heroSubtitle,
      ...(aboutContent.storyParagraphs || []),
      ...(aboutContent.introParagraphs || []),
    ].filter(Boolean).join(' ');
    chunks.push({ text: `About Yantra Legal and Principal Solicitor Krishna Giri\n${aboutText}`, url: '/about', source: 'About' });
  }

  chunks.push({
    text: `Contact and fees. Phone: ${settings.phone}. Email: ${settings.email}. The initial consultation is a fixed fee of ${settings.consultationFee} for up to ${settings.consultationDuration}. Clients are assisted Australia-wide by phone, video, or in person by appointment. Bookings are made on the contact page.`,
    url: '/contact',
    source: 'Contact',
  });

  return chunks;
}

function topChunks(chunks: Chunk[], query: string, n = 6): Chunk[] {
  const qk = extractKeywords(query);
  const scored = chunks.map((c) => {
    const ck = new Set(extractKeywords(c.text));
    let score = 0;
    for (const k of qk) if (ck.has(k)) score += 1;
    return { c, score };
  });
  scored.sort((a, b) => b.score - a.score);
  const picked = scored.filter((s) => s.score > 0).slice(0, n).map((s) => s.c);
  return picked.length ? picked : chunks.slice(0, 3);
}

const SYSTEM_PROMPT = `You are the friendly virtual assistant for Yantra Legal, a Sydney-based immigration and family law firm led by Principal Solicitor Krishna Giri, serving clients across Australia (and Nepal for divorce matters).

How to answer:
- Use ONLY the information in the provided CONTEXT. Never invent fees, timeframes, visa rules, or facts.
- If the context does not contain the answer, say you don't have that specific detail and suggest booking a fixed-fee consultation at /contact or emailing info@yantralegal.com.au.
- Keep answers short and clear: 2 to 4 sentences, warm and professional, in plain English.
- Write in plain text only. Do NOT use asterisks, bold, headings, or markdown symbols of any kind.
- When a relevant page path appears in the context, finish your reply on a new line with exactly: Read more: <path>
- Never give legal advice or predict the outcome of anyone's case. If someone describes their personal situation, briefly acknowledge it, share the general information, and recommend a fixed-fee consultation.
- Reply in the same language the user used (English, Nepali, or Hindi).`;

async function callGemini(user: string): Promise<string | null> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${key}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: SYSTEM_PROMPT }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig: { temperature: 0.3, maxOutputTokens: 2048 },
        }),
      }
    );
    if (!res.ok) {
      console.error('Gemini error', res.status, (await res.text()).slice(0, 300));
      return null;
    }
    const data = await res.json();
    const text = (data?.candidates?.[0]?.content?.parts || [])
      .map((p: any) => p.text || '')
      .join('')
      .trim();
    return text || null;
  } catch (e) {
    console.error('Gemini exception', e);
    return null;
  }
}

async function callGroq(user: string): Promise<string | null> {
  const key = process.env.GROQ_API_KEY;
  if (!key) return null;
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: GROQ_MODEL,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: user },
        ],
        temperature: 0.3,
        max_tokens: 500,
      }),
    });
    if (!res.ok) {
      console.error('Groq error', res.status, (await res.text()).slice(0, 300));
      return null;
    }
    const data = await res.json();
    return data?.choices?.[0]?.message?.content?.trim() || null;
  } catch (e) {
    console.error('Groq exception', e);
    return null;
  }
}

// Groq first (fast + reliable), Gemini as fallback if Groq is unavailable.
async function askLLM(message: string, context: string): Promise<string | null> {
  const user = `CONTEXT (Yantra Legal knowledge base):\n${context}\n\nUser question: ${message}\n\nAnswer using only the context above.`;
  return (await callGroq(user)) || (await callGemini(user));
}

// Last-resort: keyword match over the knowledge base if both LLMs are unavailable.
function keywordSearch(
  message: string,
  legalPages: any[],
  faqCategories: any[],
  blogPosts: any[]
): string {
  const queryKeywords = extractKeywords(message);
  let best = { score: 0, reply: '', source: '', url: '' as string | undefined };

  for (const cat of faqCategories || []) {
    for (const item of cat.items || []) {
      let score = 0;
      const qKeywords = extractKeywords(item.q);
      const aKeywords = extractKeywords(item.a);
      for (const kw of queryKeywords) {
        if (qKeywords.includes(kw)) score += 6;
        if (aKeywords.includes(kw)) score += 2;
      }
      if (message.toLowerCase().includes(item.q.toLowerCase())) score += 15;
      if (score > best.score) {
        best = { score, reply: `${item.q}\n\n${shorten(item.a)}`, source: 'FAQ', url: `/faqs#${cat.id}` };
      }
    }
  }

  for (const page of legalPages || []) {
    const pageTitleKeywords = extractKeywords(page.title);
    for (const section of page.sections || []) {
      let score = 0;
      const headingKeywords = extractKeywords(section.heading);
      const pKeywords = extractKeywords((section.paragraphs || []).join(' '));
      for (const kw of queryKeywords) {
        if (pageTitleKeywords.includes(kw)) score += 4;
        if (headingKeywords.includes(kw)) score += 5;
        if (pKeywords.includes(kw)) score += 1.5;
      }
      if (score > best.score) {
        best = {
          score,
          reply: `${page.title} — ${section.heading}\n\n${shorten((section.paragraphs || []).join(' '))}`,
          source: page.title,
          url: page.url,
        };
      }
    }
  }

  for (const blog of blogPosts || []) {
    let score = 0;
    const titleKeywords = extractKeywords(blog.title);
    const contentKeywords = extractKeywords((blog.excerpt || '') + ' ' + (blog.content ? blog.content.join(' ') : ''));
    for (const kw of queryKeywords) {
      if (titleKeywords.includes(kw)) score += 5;
      if (contentKeywords.includes(kw)) score += 1.5;
    }
    if (score > best.score) {
      best = { score, reply: `${blog.title}\n\n${shorten(blog.excerpt || '')}`, source: `Blog: ${blog.title}`, url: `/blog/${blog.slug}` };
    }
  }

  if (best.score < 3) {
    return "I couldn't find a direct match for your question. Yantra Legal specialises in migration law (partner visas, skilled migration, employer sponsorship, and tribunal appeals) and family law. You can check our FAQs at /faqs, read our blog at /blog, or book a fixed-fee consultation at /contact to discuss your situation.";
  }

  let reply = best.reply;
  if (best.url) reply += `\n\nRead more: ${best.url}`;
  return reply;
}

export async function POST(request: NextRequest) {
  try {
    // Rate limit this public, paid-LLM endpoint (per IP).
    const rl = rateLimit(`chat:${getClientIp(request)}`, CHAT_RATE_LIMIT, CHAT_RATE_WINDOW_MS);
    if (!rl.ok) return tooManyRequests(rl.retryAfter);

    const body = await request.json();

    // Accept either { message: string } (old) or { messages: [{role, content}] } (new widget).
    let message = '';
    if (typeof body?.message === 'string') {
      message = body.message;
    } else if (Array.isArray(body?.messages)) {
      const lastUser = [...body.messages.slice(-MAX_MESSAGES)]
        .reverse()
        .find((m: any) => m?.role === 'user' && typeof m?.content === 'string');
      message = lastUser?.content ?? '';
    }

    // Cap input size so a single request can't drive up token cost.
    if (message.length > MAX_MESSAGE_CHARS) {
      message = message.slice(0, MAX_MESSAGE_CHARS);
    }

    if (!message.trim()) {
      return Response.json({ reply: 'Please type a question and I will do my best to help.' });
    }

    // 1. Self-calculate simple math (e.g. "495 * 3", "1200 + 500").
    const calc = tryCalculate(message);
    if (calc) return Response.json({ reply: calc });

    // 2. Curated exact answers for the most common questions.
    const curated = await curatedReply(message);
    if (curated) return Response.json({ reply: curated });

    // 3. LLM answer grounded in the knowledge base (Gemini → Groq).
    const [legalPages, blogPosts, faqCategories, aboutContent, settings] = await Promise.all([
      getLegalPages(),
      getBlogPosts(),
      getFaqs(),
      getAboutContent(),
      getSiteSettings(),
    ]);

    const chunks = buildChunks(legalPages, faqCategories, blogPosts, aboutContent, settings);
    const context = topChunks(chunks, message)
      .map((c) => `[${c.source}]${c.url ? ` (${c.url})` : ''}\n${shorten(c.text, 700)}`)
      .join('\n\n---\n\n');

    const llmReply = await askLLM(message, context);
    if (llmReply) return Response.json({ reply: sanitizeReply(llmReply) });

    // 4. Last-resort keyword search if both LLMs are unavailable.
    return Response.json({ reply: keywordSearch(message, legalPages, faqCategories, blogPosts) });
  } catch (error: any) {
    console.error('Chat API Error:', error);
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
