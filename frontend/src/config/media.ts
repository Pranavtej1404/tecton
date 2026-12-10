import type { PublicTurfInfo } from '@/types/booking';
import goldenFloodlightsImg from '@/assets/venue/golden-floodlights.jpg';
import heroPitchImg from '@/assets/venue/hero-pitch.jpg';
import pitchNetsImg from '@/assets/venue/pitch-nets.jpg';
import sidelineDugoutImg from '@/assets/venue/sideline-dugout.jpg';
import turfCloseupImg from '@/assets/venue/turf-closeup.jpg';
import wideVenueImg from '@/assets/venue/wide-venue.jpg';

/**
 * Curated local venue photography for Tecton Turf.
 */
export const VENUE_MEDIA = {
  redBallOnTurf: turfCloseupImg,
  heroFloodlitPitch: goldenFloodlightsImg,
  floodlights: heroPitchImg,
  batterNets: pitchNetsImg,
  dugoutSeating: sidelineDugoutImg,
  wideVenue: wideVenueImg,
} as const;

export const VENUE_LOCATION = {
  latitude: 13.118905,
  longitude: 77.631433,
  coordinatesLabel: '13.118905, 77.631433',
  embedUrl: 'https://www.google.com/maps?q=13.118905,77.631433&z=16&output=embed',
  mapsUrl: 'https://www.google.com/maps/search/?api=1&query=13.118905,77.631433',
} as const;

export const FALLBACK_VENUE_PLACEHOLDERS: PublicTurfInfo = {
  turf_name: 'Tecton Turf',
  venue_address: '[Venue Address Placeholder — Configure in Admin Settings]',
  contact_number: '[Editable Contact Number]',
  opening_time: '06:00',
  closing_time: '23:00',
  operating_days: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'],
  slot_duration_minutes: 60,
  temp_lock_minutes: 10,
  cancellation_cutoff_hours: 2,
  surface_spec: '[Editable Surface Spec]',
  turf_dimensions: '[Editable Length × Width]',
  facility_notes: {
    lighting: '[Configurable facility note — lighting details]',
    pitch: '[Configurable facility note — pitch & equipment]',
    dugout: '[Configurable facility note — seating & parking]',
  },
  timezone: 'Asia/Kolkata',
};
