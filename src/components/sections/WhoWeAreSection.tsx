'use client';

import Image from 'next/image';
import {useTranslations} from 'next-intl';
import { motion } from 'framer-motion';
import { Button, Eyebrow } from '@/components/ui';
import { reveal } from '@/lib/motion';
import type { WhoWeAreSlide } from '@/data/types';

export function WhoWeAreSection({
  statement,
  items,
}: {
  statement: string;
  items: WhoWeAreSlide[];
}) {
  const t = useTranslations('WhoWeAre');

  return (
    <section id="about" className="bg-white">
      <div className="mx-auto max-w-6xl px-6 md:px-12 lg:px-20">
        <div className="grid grid-cols-1 gap-12 md:grid-cols-2 md:gap-16 lg:gap-24">
          {/* A viewport-tall sticky box, so the statement holds the vertical
              centre while the entries beside it scroll past. */}
          <div className="py-20 md:sticky md:top-0 md:flex md:h-screen md:items-center md:self-start md:py-0">
            <motion.div {...reveal}>
              <Eyebrow className="font-bold">{t('eyebrow')}</Eyebrow>
              <p className="display mt-5 text-3xl font-bold leading-[1.12] text-navy md:text-4xl lg:text-[2.75rem]">
                {statement}
              </p>
              <div className="mt-12 flex max-w-md gap-4">
                <Button
                  href="/register"
                  className="min-h-14 flex-1 whitespace-nowrap px-8 py-4 text-base font-bold"
                >
                  {t('join')}
                </Button>
                <Button
                  href="/#cycle"
                  variant="ghost-dark"
                  className="min-h-14 flex-1 whitespace-nowrap border-cyan px-8 py-4 text-base font-bold text-cyan hover:bg-cyan/10"
                >
                  {t('readMore')}
                </Button>
              </div>
            </motion.div>
          </div>

          <div>
            {items.map((item) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 32 }}
                whileInView={{ opacity: 1, y: 0 }}
                /* once:false so each entry fades back out on the way past. The
                   margin keeps the active band around the vertical centre. */
                viewport={{ once: false, margin: '-30% 0px -30% 0px' }}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                className="flex min-h-screen snap-center flex-col justify-center py-16 md:py-0"
              >
                <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-orange-50">
                  <Image
                    src={item.image}
                    alt=""
                    fill
                    sizes="(min-width: 768px) 50vw, 100vw"
                    className="object-cover"
                  />
                </div>
                <h3 className="mt-6 text-xl font-bold leading-snug text-navy">
                  {item.title}
                </h3>
                <p className="mt-2 text-base leading-relaxed text-ink-body">
                  {item.body}
                </p>
              </motion.div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
