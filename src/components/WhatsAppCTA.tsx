'use client';

import React from 'react';
import { Icon } from '@iconify/react';

// Floating WhatsApp button. Pass the firm's WhatsApp number from settings.
const DEFAULT_MESSAGE =
  "Hello Yantra Legal, I'd like to ask about your legal services.";

export default function WhatsAppCTA({
  phone = '61402402120',
  message = DEFAULT_MESSAGE,
}: {
  phone?: string;
  message?: string;
}) {
  const digits = (phone || '').replace(/\D/g, '') || '61402402120';
  const href = `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="yl-whatsapp-cta"
      aria-label="Chat with us on WhatsApp"
      title="Chat on WhatsApp"
    >
      <Icon icon="ic:baseline-whatsapp" width="30" height="30" aria-hidden="true" />

      <style>{css}</style>
    </a>
  );
}

const css = `
.yl-whatsapp-cta {
  position: fixed;
  left: 24px;
  bottom: 24px;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: #25D366;
  color: #ffffff;
  text-decoration: none;
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.18);
  transition: background 0.2s ease;
}
.yl-whatsapp-cta:hover {
  background: #1da851;
}
@media (max-width: 600px) {
  .yl-whatsapp-cta {
    left: 16px;
    bottom: 16px;
    width: 48px;
    height: 48px;
  }
}
`;
