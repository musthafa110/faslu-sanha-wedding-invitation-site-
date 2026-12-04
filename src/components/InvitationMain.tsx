import { motion } from 'motion/react';
import { ScrollingBackgroundVideo } from './ScrollingBackgroundVideo';
import { HeroSection } from './HeroSection';
import { CoupleSection } from './CoupleSection';
import { VenueSection } from './VenueSection';
import { AttendanceSection } from './AttendanceSection';
import { Footer } from './Footer';

interface InvitationMainProps {
  onFirstSubmitSuccess: () => void;
}

export default function InvitationMain({ onFirstSubmitSuccess }: InvitationMainProps) {
  return (
    <>
      <ScrollingBackgroundVideo />
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.75, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-10"
      >
        <main>
          <HeroSection />
          <CoupleSection />
          <VenueSection />
          <AttendanceSection onFirstSubmitSuccess={onFirstSubmitSuccess} />
        </main>

        <Footer />
      </motion.div>
    </>
  );
}
