'use client';

import {useEffect, useState} from 'react';
import {Check, Link2} from 'lucide-react';

/** Share links for a post. The page address is read in the browser, so it is right on every domain. */
export function ShareButtons({title}: {title: string}) {
  const [copied, setCopied] = useState(false);
  // Read after mount so the server and browser render the same links first.
  const [url, setUrl] = useState('');
  useEffect(() => setUrl(window.location.href), []);
  const text = encodeURIComponent(title);
  const link = encodeURIComponent(url);
  const item = 'inline-flex h-9 items-center gap-1.5 rounded-full border-[1.5px] border-navy/15 bg-white px-3.5 text-[13px] font-semibold text-navy hover:border-navy/40';

  return (
    <div className="flex flex-wrap gap-2">
      <a className={item} href={`https://wa.me/?text=${text}%20${link}`} target="_blank" rel="noopener noreferrer">
        WhatsApp
      </a>
      <a className={item} href={`https://twitter.com/intent/tweet?text=${text}&url=${link}`} target="_blank" rel="noopener noreferrer">
        X
      </a>
      <a className={item} href={`https://www.linkedin.com/sharing/share-offsite/?url=${link}`} target="_blank" rel="noopener noreferrer">
        LinkedIn
      </a>
      <button
        type="button"
        className={item}
        onClick={() => {
          void navigator.clipboard?.writeText(window.location.href).then(() => {
            setCopied(true);
            window.setTimeout(() => setCopied(false), 2000);
          });
        }}
      >
        {copied ? <Check size={14} aria-hidden /> : <Link2 size={14} aria-hidden />}
        {copied ? 'Copied' : 'Copy link'}
      </button>
    </div>
  );
}
