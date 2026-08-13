import { NextRequest } from 'next/server';
import { getLegalPages, getBlogPosts, getFaqs, getAboutContent } from '@/lib/dataFetcher';

export const dynamic = 'force-dynamic';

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

export async function POST(request: NextRequest) {
  try {
    const { message } = await request.json();
    if (!message || typeof message !== 'string') {
      return Response.json({ error: 'Message is required' }, { status: 400 });
    }

    const queryKeywords = extractKeywords(message);
    if (queryKeywords.length === 0) {
      return Response.json({
        reply: "I'm here to help! Could you please ask a more specific question about our services, visas, or legal procedures?"
      });
    }

    // Fetch site data
    const [legalPages, blogPosts, faqCategories, aboutContent] = await Promise.all([
      getLegalPages(),
      getBlogPosts(),
      getFaqs(),
      getAboutContent()
    ]);

    let bestMatch: {
      score: number;
      reply: string;
      source: string;
      url?: string;
    } = { score: 0, reply: '', source: '' };

    // 1. Score FAQs
    for (const cat of faqCategories) {
      for (const item of cat.items) {
        let score = 0;
        const qKeywords = extractKeywords(item.q);
        const aKeywords = extractKeywords(item.a);

        // Substantial boost for keyword overlap in question
        for (const kw of queryKeywords) {
          if (qKeywords.includes(kw)) score += 6;
          if (aKeywords.includes(kw)) score += 2;
        }

        // Exact substring matching bonus
        if (message.toLowerCase().includes(item.q.toLowerCase())) {
          score += 15;
        }

        if (score > bestMatch.score) {
          bestMatch = {
            score,
            reply: `Based on our FAQ under **${cat.shortName}**:\n\n**Q: ${item.q}**\n\n${item.a}`,
            source: 'FAQ',
            url: `/faqs#${cat.id}`
          };
        }
      }
    }

    // 2. Score Legal Pages
    for (const page of legalPages) {
      const pageTitleKeywords = extractKeywords(page.title);
      for (const section of page.sections) {
        let score = 0;
        const headingKeywords = extractKeywords(section.heading);
        const pKeywords = extractKeywords(section.paragraphs.join(' '));

        for (const kw of queryKeywords) {
          if (pageTitleKeywords.includes(kw)) score += 4;
          if (headingKeywords.includes(kw)) score += 5;
          if (pKeywords.includes(kw)) score += 1.5;
        }

        if (score > bestMatch.score) {
          const bodyText = section.paragraphs.join('\n\n');
          bestMatch = {
            score,
            reply: `According to our **${page.title} — ${section.heading}** service page:\n\n${bodyText}`,
            source: page.title,
            url: page.url
          };
        }
      }
    }

    // 3. Score Blog Posts
    for (const blog of blogPosts) {
      let score = 0;
      const titleKeywords = extractKeywords(blog.title);
      const contentKeywords = extractKeywords((blog.excerpt || '') + ' ' + (blog.content ? blog.content.join(' ') : ''));

      for (const kw of queryKeywords) {
        if (titleKeywords.includes(kw)) score += 5;
        if (contentKeywords.includes(kw)) score += 1.5;
      }

      if (score > bestMatch.score) {
        bestMatch = {
          score,
          reply: `In our blog post **"${blog.title}"**:\n\n${blog.excerpt || ''}`,
          source: `Blog: ${blog.title}`,
          url: `/blog/${blog.slug}`
        };
      }
    }

    // Fallback if score is too low
    if (bestMatch.score < 3) {
      return Response.json({
        reply: "I couldn't find a direct match for your question. However, Yantra Legal specializes in **Migration Law** (including Partner Visas, Skilled Migration, Employer Sponsorship, and tribunal appeals) and **Family Law**.\n\nWould you like to:\n* Check our [Frequently Asked Questions](/faqs)\n* Read our latest [Updates & Blog](/blog)\n* Or [Book a fixed-fee consultation](/contact) to discuss your situation in detail?"
      });
    }

    // Append link if url is provided
    let finalReply = bestMatch.reply;
    if (bestMatch.url) {
      finalReply += `\n\n🔗 *Read more on our [${bestMatch.source}](${bestMatch.url}) page.*`;
    }

    return Response.json({ reply: finalReply });
  } catch (error: any) {
    console.error('Chat API Error:', error);
    return Response.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
