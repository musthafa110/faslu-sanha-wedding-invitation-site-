import { motion } from 'motion/react';
import { SubtleRosetteAccent } from './IslamicOrnaments';

export function CoupleSection() {
  return (
    <section
      id="couple"
      aria-label="Couple and Family Introduction"
      className="pt-5 sm:pt-7 pb-14 sm:pb-20 px-6"
    >
      <div className="max-w-xl mx-auto">
        <div className="flex flex-col items-center gap-9 sm:gap-11">
          {/* Groom */}
          <motion.article
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center text-center px-4 py-2"
          >
            <p className="text-[11px] tracking-[0.34em] uppercase text-[#A98743] font-medium">
              GROOM
            </p>
            <h2 className="mt-3 flex justify-center">
              <picture>
                <source
                  srcSet="/assets/aistudio/faslu_dark_green_transparent_c41250ff.webp"
                  type="image/webp"
                />
                <img
                  src="/assets/aistudio/faslu_dark_green_transparent_c41250ff.png"
                  alt="FASLU"
                  width={1238}
                  height={632}
                  decoding="async"
                  draggable={false}
                  className="block h-[76px] sm:h-[88px] w-auto max-w-full object-contain select-none"
                />
              </picture>
            </h2>
            <p className="mt-5 text-sm sm:text-base text-[#1D2B26] font-medium leading-relaxed">
              Son of Mr. Unneen Kutty &amp; Mrs. Rukkiya
            </p>
            <address className="mt-2.5 not-italic text-sm text-[#4A5752] leading-relaxed">
              Paleth (H), Rangattoor,
              <br />
              Malappuram District, Kerala.
            </address>
          </motion.article>

          {/* Ornamental Center Ampersand */}
          <div className="flex flex-col items-center justify-center gap-2.5" aria-hidden="true">
            <span className="font-serif italic text-3xl text-[#A98743]">&amp;</span>
            <SubtleRosetteAccent />
          </div>

          {/* Bride */}
          <motion.article
            initial={{ opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.7, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center text-center px-4 py-2"
          >
            <p className="text-[11px] tracking-[0.34em] uppercase text-[#A98743] font-medium">
              BRIDE
            </p>
            <h2 className="mt-3 flex justify-center">
              <picture>
                <source
                  srcSet="/assets/aistudio/sanha_dark_green_transparent_5ae537c0.webp"
                  type="image/webp"
                />
                <img
                  src="/assets/aistudio/sanha_dark_green_transparent_5ae537c0.png"
                  alt="SANHA"
                  width={1303}
                  height={643}
                  decoding="async"
                  draggable={false}
                  className="block h-[76px] sm:h-[88px] w-auto max-w-full object-contain select-none"
                />
              </picture>
            </h2>
            <p className="mt-5 text-sm sm:text-base text-[#1D2B26] font-medium leading-relaxed">
              Daughter of Mr. Shahul Hameed &amp; Mrs. Sareena
            </p>
            <address className="mt-2.5 not-italic text-sm text-[#4A5752] leading-relaxed">
              Vattam Kalathil (H),
              <br />
              Perunthalloor.
            </address>
          </motion.article>
        </div>
      </div>
    </section>
  );
}
