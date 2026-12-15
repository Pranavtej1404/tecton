import { useQuery } from '@tanstack/react-query';
import { motion, useReducedMotion } from 'framer-motion';
import { Link } from 'react-router-dom';
import { MapPin, Percent } from 'lucide-react';
import { CtaBoundaryCurve, HeroBoundaryArcs } from '@/components/cricket/BoundaryArcSvg';
import { CricketBallMark } from '@/components/cricket/CricketBallMark';
import { buttonClassName } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ImageFrame } from '@/components/ui/ImageFrame';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { FALLBACK_VENUE_PLACEHOLDERS, VENUE_MEDIA } from '@/config/media';
import { PublicLayout } from '@/layouts/PublicLayout';
import { fetchPublicTurf } from '@/services/publicApi';
import { formatDisplayDate } from '@/utils/slots';

const FACILITY_PREVIEWS = [
  {
    title: 'High-Mast Floodlights',
    subtitle: 'Evening & Night Fixtures',
    description:
      'Even, glare-free illumination across the crease and outfield so bowlers and batters track every delivery clearly.',
    image: VENUE_MEDIA.floodlights,
    alt: 'High-mast floodlights and enclosed box cricket turf at Tecton Turf',
  },
  {
    title: 'True-Bounce Turf & Nets',
    subtitle: 'Shock-Absorbing Surface',
    description:
      'Dense monofilament turf with consistent pace and taut overhead enclosure netting built for uninterrupted overs.',
    image: VENUE_MEDIA.batterNets,
    alt: 'Center batting pitch strip and enclosed green turf at Tecton Turf',
  },
  {
    title: "Players' Dugout",
    subtitle: 'Sideline & Kit Staging',
    description:
      'Shaded bench seating, kit bag storage, and clear pitch sightlines for waiting squads between innings.',
    image: VENUE_MEDIA.dugoutSeating,
    alt: 'Striped box cricket turf and sideline enclosure at Tecton Turf',
  },
] as const;

const BOOKING_STEPS = [
  {
    step: 'STEP 01',
    title: 'Pick Your Hours',
    body: 'Select a date and one or more consecutive one-hour slots.',
  },
  {
    step: 'STEP 02',
    title: 'Enter Mobile',
    body: 'Confirm as a guest with your mobile number—no login or online payment.',
  },
  {
    step: 'STEP 03',
    title: 'Get Booking ID',
    body: 'Receive your unique Booking ID to manage or cancel within policy.',
  },
] as const;

export function HomePage() {
  const prefersReducedMotion = useReducedMotion();
  const turfQuery = useQuery({
    queryKey: ['public', 'turf'],
    queryFn: fetchPublicTurf,
    retry: 1,
  });

  const venue = turfQuery.data ?? FALLBACK_VENUE_PLACEHOLDERS;

  return (
    <PublicLayout>
      {/* ASYMMETRICAL EDITORIAL HERO */}
      <section className="relative max-w-[1360px] w-full mx-auto px-4 md:px-8 pt-6 md:pt-12 pb-10 md:pb-16">
        <HeroBoundaryArcs className="hidden md:block absolute top-4 right-8 w-72 h-72" />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-center relative z-10">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.2, 0, 0, 1] }}
            className="lg:col-span-5 flex flex-col gap-5 md:gap-6"
          >
            <div className="flex items-center gap-2.5 md:gap-3">
              <span className="h-px w-6 md:w-10 bg-boundary-sand" />
              <span className="font-label text-label-sm md:text-label-md uppercase tracking-widest text-on-turf-sage">
                Independent Box Cricket Ground
              </span>
            </div>

            <h1 className="font-display text-display-xl-mobile md:text-display-xl uppercase tracking-tight text-on-turf-sage">
              Your Game.
              <br />
              Your Ground.
            </h1>

            <p className="font-body text-body-md md:text-body-lg text-on-turf-sage max-w-prose">
              Built for clean strokeplay under floodlights. {venue.turf_name} offers a
              tournament-grade enclosed artificial pitch with fixed one-hour match slots,
              transparent availability, and instant guest booking.
            </p>

            {/* Mobile Hero Photo */}
            <div className="lg:hidden">
              <ImageFrame
                src={VENUE_MEDIA.heroFloodlitPitch}
                alt="Tecton Turf box cricket pitch at dusk under floodlights"
                imageClassName="h-56 sm:h-72"
                overlay={
                  <div className="mt-2 bg-deep-pitch text-on-deep-pitch px-3 py-2 rounded-sm flex items-center justify-between">
                    <span className="font-headline text-headline-sm uppercase">
                      Floodlit Box Pitch
                    </span>
                    <span className="font-mono text-mono-sm">60 MIN</span>
                  </div>
                }
              />
            </div>

            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3 md:gap-4 pt-1">
              <Link to="/book" className={buttonClassName({ variant: 'primary', size: 'lg' })}>
                Book a Slot
              </Link>
              <Link to="/turf" className={buttonClassName({ variant: 'secondary', size: 'lg' })}>
                Explore the Turf
              </Link>
            </div>

            {turfQuery.data?.active_discounts && turfQuery.data.active_discounts.length > 0 && (
              <div className="bg-warm-beige border-2 border-cricket-red rounded-sm p-3.5 flex flex-col gap-2 max-w-md">
                <div className="flex items-center gap-2 font-label text-label-sm uppercase tracking-wider text-cricket-red font-bold">
                  <Percent className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Special Discount Offers Live</span>
                </div>
                <div className="space-y-1.5">
                  {turfQuery.data.active_discounts.slice(0, 2).map((disc) => (
                    <div
                      key={disc.id}
                      className="flex items-center justify-between gap-2 text-body-sm"
                    >
                      <span className="font-medium text-deep-pitch">
                        {disc.name} · {formatDisplayDate(disc.start_date)} –{' '}
                        {formatDisplayDate(disc.end_date)} ({disc.time_window_label})
                      </span>
                      <span className="px-2 py-0.5 rounded-sm bg-cricket-red text-on-cricket-red font-mono text-mono-sm font-bold shrink-0">
                        {disc.discount_percent}% OFF
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Signature Turf Surface Anchor Card */}
            <Card paperTexture className="flex mt-1 sm:mt-2 p-3 sm:p-4 items-center gap-3 sm:gap-4 max-w-sm">
              <img
                src={VENUE_MEDIA.redBallOnTurf}
                alt="Close-up of lush green synthetic cricket turf at Tecton Turf"
                className="w-12 h-12 sm:w-16 sm:h-16 rounded-full object-cover border-2 border-cricket-red shrink-0"
              />
              <div className="flex flex-col gap-0.5">
                <span className="font-label text-label-sm sm:text-label-md uppercase tracking-wider text-deep-pitch">
                  One-Hour Match Slots
                </span>
                <span className="font-body text-body-sm text-on-warm-beige">
                  Guest booking with mobile number. No account required.
                </span>
              </div>
            </Card>
          </motion.div>

          {/* Desktop Asymmetrical Hero Photograph + Crease Frame */}
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.06, ease: [0.2, 0, 0, 1] }}
            className="hidden lg:block lg:col-span-7 relative"
          >
            <ImageFrame
              src={VENUE_MEDIA.heroFloodlitPitch}
              alt="Tecton Turf box cricket pitch at dusk under floodlights"
              imageClassName="h-[520px]"
              overlay={
                <div className="absolute bottom-6 left-6 right-6 bg-deep-pitch text-on-deep-pitch border border-boundary-sand px-5 py-3.5 rounded-sm flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <CricketBallMark size="md" />
                    <span className="font-headline text-headline-sm uppercase tracking-wide">
                      Enclosed Box Pitch · Floodlit
                    </span>
                  </div>
                  <span className="font-mono text-mono-sm tabular-nums">60-MIN SLOTS</span>
                </div>
              }
            />
          </motion.div>
        </div>
      </section>

      {/* SHORT INTRODUCTION & BOUNDARY RULE */}
      <section className="bg-warm-beige text-on-warm-beige border-y border-boundary-sand py-10 md:py-16 paper-texture">
        <div className="max-w-[1360px] mx-auto px-4 md:px-8 grid grid-cols-1 md:grid-cols-12 gap-6 md:gap-8 items-center">
          <div className="md:col-span-4">
            <span className="font-label text-label-md uppercase tracking-widest text-secondary-ink">
              The Club Standard
            </span>
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg uppercase mt-2">
              A Ground Built For Serious Tape & Leather Play
            </h2>
          </div>
          <div className="md:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-6 md:gap-8 md:border-l md:border-boundary-sand md:pl-8">
            <p className="font-body text-body-md">
              {venue.turf_name} strips away the clutter of multi-sport complexes. Every inch—from
              the true-bounce artificial surface to the high-tension perimeter netting—is tuned for
              fast-paced box cricket.
            </p>
            <p className="font-body text-body-md">
              Whether you are organising an evening 6-a-side fixture or locking in consecutive hours
              for a weekend knockout, slots are reserved cleanly in fixed one-hour blocks.
            </p>
          </div>
        </div>
      </section>

      {/* FACILITIES & GALLERY PREVIEW */}
      <section className="max-w-[1360px] w-full mx-auto px-4 md:px-8 py-10 md:py-16">
        <div className="border-b border-boundary-sand pb-4 mb-8">
          <SectionHeading
            eyebrow="On The Ground"
            title="Turf Facilities"
            action={
              <Link
                to="/turf"
                className="font-label text-label-lg uppercase tracking-wider text-on-turf-sage underline underline-offset-4 hover:text-deep-pitch min-h-[44px] inline-flex items-center"
              >
                View Full Venue Details
              </Link>
            }
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6 items-stretch">
          {FACILITY_PREVIEWS.map((facility) => (
            <Card key={facility.title} className="overflow-hidden flex flex-col h-full">
              <img
                src={facility.image}
                alt={facility.alt}
                loading="lazy"
                className="w-full h-44 md:h-52 object-cover border-b border-boundary-sand"
              />
              <div className="px-5 md:px-6 pt-4 md:pt-5 pb-2">
                <h3 className="font-headline text-headline-sm uppercase">{facility.title}</h3>
                <p className="font-body text-body-sm text-secondary-ink">{facility.subtitle}</p>
              </div>
              <div className="px-5 md:px-6 pb-5 md:pb-6">
                <p className="font-body text-body-sm md:text-body-md">{facility.description}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>

      {/* HOW BOOKING WORKS + LOCATION PREVIEW */}
      <section className="bg-moss-grey text-on-moss-grey border-y border-boundary-sand py-10 md:py-16">
        <div className="max-w-[1360px] mx-auto px-4 md:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          <div className="lg:col-span-7 flex flex-col gap-5">
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg uppercase">
              Three Steps To The Crease
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {BOOKING_STEPS.map((item) => (
                <Card key={item.step} className="p-5 flex flex-col gap-2">
                  <span className="font-mono text-mono-md text-deep-pitch font-bold">
                    {item.step}
                  </span>
                  <h3 className="font-headline text-headline-sm uppercase">{item.title}</h3>
                  <p className="font-body text-body-sm text-secondary-ink">{item.body}</p>
                </Card>
              ))}
            </div>
          </div>

          <Card paperTexture className="lg:col-span-5 p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-boundary-sand pb-3">
              <h3 className="font-headline text-headline-md uppercase">Location Preview</h3>
              <MapPin className="w-5 h-5 text-cricket-red shrink-0" aria-hidden="true" />
            </div>
            <p className="font-body text-body-md">{venue.venue_address}</p>
            <p className="font-body text-body-sm text-secondary-ink">
              Operating Hours:{' '}
              <span className="font-mono">
                {venue.opening_time} – {venue.closing_time}
              </span>
            </p>
            <div className="pt-2 flex flex-wrap items-center gap-4">
              <Link to="/book" className={buttonClassName({ variant: 'primary' })}>
                Book a Slot
              </Link>
              <Link
                to="/turf#location"
                className="font-label text-label-md uppercase tracking-wider text-on-warm-beige underline underline-offset-4 min-h-[44px] inline-flex items-center"
              >
                View Map & Contact
              </Link>
            </div>
          </Card>
        </div>
      </section>

      {/* FINAL BOOKING CTA */}
      <section className="max-w-[1360px] w-full mx-auto px-4 md:px-8 py-10 md:py-16 text-center">
        <Card variant="deep-pitch" className="p-6 md:p-12 flex flex-col items-center gap-4 md:gap-5">
          <CtaBoundaryCurve />
          <h2 className="font-display text-display-lg-mobile md:text-display-lg uppercase">
            Ready For The First Ball?
          </h2>
          <p className="font-body text-body-md md:text-body-lg max-w-xl">
            Lock in your one-hour turf slot in under a minute. Guest checkout, instant Booking ID.
          </p>
          <Link to="/book" className={buttonClassName({ variant: 'primary', size: 'lg' })}>
            Book a Slot Now
          </Link>
        </Card>
      </section>
    </PublicLayout>
  );
}
