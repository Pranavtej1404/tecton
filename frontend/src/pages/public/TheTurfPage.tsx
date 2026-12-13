import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { CarFront, ExternalLink, Lightbulb, Map, ShieldCheck } from 'lucide-react';
import { buttonClassName } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ImageFrame } from '@/components/ui/ImageFrame';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { FALLBACK_VENUE_PLACEHOLDERS, VENUE_LOCATION, VENUE_MEDIA } from '@/config/media';
import { PublicLayout } from '@/layouts/PublicLayout';
import { fetchPublicTurf } from '@/services/publicApi';

export function TheTurfPage() {
  const turfQuery = useQuery({
    queryKey: ['public', 'turf'],
    queryFn: fetchPublicTurf,
    retry: 1,
  });

  const venue = turfQuery.data ?? FALLBACK_VENUE_PLACEHOLDERS;

  return (
    <PublicLayout>
      {/* EDITORIAL HEADING + LARGE VENUE PHOTO */}
      <section className="max-w-[1360px] w-full mx-auto px-4 md:px-8 pt-6 md:pt-12 pb-10 md:pb-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-end mb-6 md:mb-8">
          <div className="lg:col-span-7">
            <span className="font-label text-label-sm md:text-label-md uppercase tracking-widest text-on-turf-sage">
              The Ground
            </span>
            <h1 className="font-display text-display-xl-mobile md:text-display-xl uppercase text-on-turf-sage mt-1">
              Built For Clean Bounce & Sharp Sightlines.
            </h1>
          </div>
          <div className="lg:col-span-5 lg:border-l lg:border-boundary-sand lg:pl-6">
            <p className="font-body text-body-md text-on-turf-sage">
              Every specification at {venue.turf_name}—from overhead net clearance to floodlight
              placement—is designed around uninterrupted box cricket.
            </p>
          </div>
        </div>

        <ImageFrame
          src={VENUE_MEDIA.wideVenue}
          alt="Wide view of Tecton Turf box cricket venue"
          imageClassName="h-52 sm:h-72 lg:h-[460px]"
        />
      </section>

      {/* ASYMMETRICAL GALLERY + VENUE SPECIFICATIONS */}
      <section className="bg-warm-beige text-on-warm-beige border-y border-boundary-sand py-10 md:py-16 paper-texture">
        <div className="max-w-[1360px] mx-auto px-4 md:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
          <div className="lg:col-span-5 flex flex-col gap-5">
            <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg uppercase">
              Venue Specifications
            </h2>
            <p className="font-body text-body-md">
              Verified venue measurements and operating hours are managed directly in Admin Settings
              and reflected below.
            </p>
            <dl className="divide-y divide-boundary-sand border-y border-boundary-sand">
              <div className="py-3.5 flex items-center justify-between gap-3">
                <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                  Playing Surface
                </dt>
                <dd className="font-body text-body-sm md:text-body-md font-medium text-right">
                  {venue.surface_spec}
                </dd>
              </div>
              <div className="py-3.5 flex items-center justify-between gap-3">
                <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                  Turf Dimensions
                </dt>
                <dd className="font-mono text-mono-sm md:text-mono-md text-right">
                  {venue.turf_dimensions}
                </dd>
              </div>
              <div className="py-3.5 flex items-center justify-between gap-3">
                <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                  Slot Duration
                </dt>
                <dd className="font-mono text-mono-sm md:text-mono-md">1 Hour (Fixed)</dd>
              </div>
              <div className="py-3.5 flex items-center justify-between gap-3">
                <dt className="font-label text-label-sm md:text-label-md uppercase text-secondary-ink">
                  Operating Hours
                </dt>
                <dd className="font-mono text-mono-sm md:text-mono-md text-right">
                  {venue.opening_time} – {venue.closing_time}
                </dd>
              </div>
            </dl>
          </div>

          <div className="lg:col-span-7 grid grid-cols-2 lg:grid-cols-12 gap-3 md:gap-4 items-start">
            <div className="lg:col-span-7 border border-boundary-sand p-2 bg-muted-beige rounded-sm">
              <img
                src={VENUE_MEDIA.batterNets}
                alt="Center batting strip and striped turf at Tecton Turf"
                loading="lazy"
                className="w-full h-36 sm:h-56 lg:h-72 object-cover rounded-sm"
              />
            </div>
            <div className="lg:col-span-5 border border-boundary-sand p-2 bg-muted-beige rounded-sm lg:mt-8">
              <img
                src={VENUE_MEDIA.dugoutSeating}
                alt="Enclosed pitch sideline and perimeter nets at Tecton Turf"
                loading="lazy"
                className="w-full h-36 sm:h-56 lg:h-64 object-cover rounded-sm"
              />
            </div>
          </div>
        </div>
      </section>

      {/* FACILITIES SECTION */}
      <section className="max-w-[1360px] w-full mx-auto px-4 md:px-8 py-10 md:py-16">
        <SectionHeading title="Club Facilities" className="mb-6 md:mb-8" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 md:gap-6">
          <Card className="p-6 flex flex-col gap-2.5">
            <Lightbulb className="w-6 h-6 text-cricket-red" aria-hidden="true" />
            <h3 className="font-headline text-headline-sm uppercase">Floodlit Enclosure</h3>
            <p className="font-body text-body-sm text-secondary-ink">
              {venue.facility_notes.lighting ?? FALLBACK_VENUE_PLACEHOLDERS.facility_notes.lighting}
            </p>
          </Card>
          <Card className="p-6 flex flex-col gap-2.5">
            <ShieldCheck className="w-6 h-6 text-cricket-red" aria-hidden="true" />
            <h3 className="font-headline text-headline-sm uppercase">Pitch & Stumps</h3>
            <p className="font-body text-body-sm text-secondary-ink">
              {venue.facility_notes.pitch ?? FALLBACK_VENUE_PLACEHOLDERS.facility_notes.pitch}
            </p>
          </Card>
          <Card className="p-6 flex flex-col gap-2.5">
            <CarFront className="w-6 h-6 text-cricket-red" aria-hidden="true" />
            <h3 className="font-headline text-headline-sm uppercase">Dugout & Parking</h3>
            <p className="font-body text-body-sm text-secondary-ink">
              {venue.facility_notes.dugout ?? FALLBACK_VENUE_PLACEHOLDERS.facility_notes.dugout}
            </p>
          </Card>
        </div>
      </section>

      {/* LOCATION AND CONTACT SECTION */}
      <section
        id="location"
        className="bg-moss-grey text-on-moss-grey border-t border-boundary-sand py-10 md:py-16"
      >
        <div className="max-w-[1360px] mx-auto px-4 md:px-8 grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-stretch">
          <Card paperTexture className="lg:col-span-5 p-6 md:p-8 flex flex-col justify-between gap-6">
            <div className="flex flex-col gap-4">
              <span className="font-label text-label-md uppercase tracking-widest text-deep-pitch">
                Location & Contact
              </span>
              <h2 className="font-headline text-headline-lg-mobile md:text-headline-lg uppercase">
                Find {venue.turf_name}
              </h2>
              <div className="space-y-4 pt-3 border-t border-boundary-sand">
                <div>
                  <span className="font-label text-label-sm uppercase text-secondary-ink">
                    Turf Address
                  </span>
                  <p className="font-body text-body-md font-medium mt-0.5">{venue.venue_address}</p>
                  <a
                    href={VENUE_LOCATION.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1.5 font-label text-label-sm uppercase tracking-wider text-deep-pitch underline underline-offset-4 hover:text-cricket-red min-h-[36px]"
                  >
                    <span>Get Directions</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                </div>
                <div>
                  <span className="font-label text-label-sm uppercase text-secondary-ink">
                    Club Desk Phone
                  </span>
                  <p className="font-mono text-mono-md mt-0.5">{venue.contact_number}</p>
                </div>
                <div>
                  <span className="font-label text-label-sm uppercase text-secondary-ink">
                    Operating Hours
                  </span>
                  <p className="font-mono text-mono-md mt-0.5">
                    {venue.opening_time} – {venue.closing_time} ({venue.operating_days.join(', ').toUpperCase()})
                  </p>
                </div>
              </div>
            </div>
            <Link to="/book" className={buttonClassName({ variant: 'primary', fullWidth: true })}>
              Book a Slot
            </Link>
          </Card>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Card className="p-5 flex flex-col justify-between gap-4">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md uppercase text-secondary-ink">
                  Map Preview
                </span>
                <Map className="w-5 h-5 text-cricket-red" aria-hidden="true" />
              </div>
              <div className="overflow-hidden rounded-sm border border-boundary-sand bg-muted-beige">
                <iframe
                  title={`${venue.turf_name} Location Map`}
                  src={VENUE_LOCATION.embedUrl}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="w-full h-52 md:h-60 border-0"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-mono-sm text-secondary-ink">
                  {VENUE_LOCATION.coordinatesLabel}
                </span>
                <a
                  href={VENUE_LOCATION.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-label text-label-sm uppercase tracking-wider text-deep-pitch underline underline-offset-4 hover:text-cricket-red min-h-[36px]"
                >
                  <span>Open in Google Maps</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            </Card>
            <Card className="p-2 hidden sm:block">
              <img
                src={VENUE_MEDIA.floodlights}
                alt="Tecton Turf enclosed box pitch with perimeter floodlights"
                loading="lazy"
                className="w-full h-full min-h-[260px] object-cover rounded-sm"
              />
            </Card>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
