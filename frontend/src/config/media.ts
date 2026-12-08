import type { PublicTurfInfo } from '@/types/booking';

/**
 * Centralized venue photography placeholders (replaced with final club photos in Sprint 8).
 */
export const VENUE_MEDIA = {
  redBallOnTurf:
    'https://lh3.googleusercontent.com/aida/ALJJyrBFum7IA0RKxrMkjiya8B_vA0LezLkQFu6_t1BqzH7kc0G100rd2N2ymLkwZdIN1IRRgzTj_MnX8MdrtwkHZ1sfGRhYfYfo6CNuxp62x6IinkWYdCw84Y1Z2RzUpRmTG5y5aHn_G6m9EHS-fzHNb00f_aVrAn8JwoGWE44EOt3K1x1gjZnwMZ0AV1_8CqNFej4awwE03yL4PR_uF4wXBuxQdJOSVJNfjACdG_q4aNoXrZksUds7GJ1ZAnc_qIAiiw',
  heroFloodlitPitch:
    'https://lh3.googleusercontent.com/aida/ALJJyrB-IBO3-qdI_Xs9-ijY7qi0Q5Tanmk1PFxAsHzRuHOyrH3d4xtgqKdoTxiJYuo1EOr3rIzuXMxsUpi2PjdVaeEeZFhkp_FQ_6H7dlPMDRbp-aRyxYNO9hQC3V9sOu-zE0QwI2WNgBlQ11dLwh0xJjRTfj6j1qcSgrPhNe03BB64lMFE3EUoZX04izx4p6Bvoi4pFZoDxfzwJka-BsetH0UbUweC67z3T1BNMeciHmEw-Y537jQySSgpjxA',
  floodlights:
    'https://lh3.googleusercontent.com/aida/ALJJyrDQCBg_tI82BX_zVIWPEeNkxT2DsMlpP-BJo4r6NYViyQLH-qYCGYDa7kePAXp4BGXBDE68GSzc5EXf5ZKiGG7SBR4mwOICERNT6BSfnPKnI59nFbhY8ZHLARIEzko_eRbU97u1s9_Knif8A4awci15c5LUa3jLBblBJdEb3uUWEiJW4r31e7BJ-066dAEmQ1r828qyMncjdFovM6z3wHCudwk06Zm58NxwBAKTldWRHeB62_TZcKeAYImNdbtUnAs',
  batterNets:
    'https://lh3.googleusercontent.com/aida/ALJJyrBi2brUflLZnGdGotBhC2fPP5SAQusWVohb3LDsxFBbBijgz6hfSIHQm7QhLs8p9ZR9ms9Vo3B3yKzQE5loGkKW5Ev2og9iDmd4OT8ekqhJslWQOKMfZ_lycCQd1lP715UX8v6HuNUF0F04U9V7wk7SRFyW44hJUUVAuwW_PciLxSEJ5wDZS9OeMzJBQA5AxQDpvjJ4zhNPi7wfberLGSisaviRkS1ccFvjILIuHbd-FjGaOy2-hBTvWIM',
  dugoutSeating:
    'https://lh3.googleusercontent.com/aida/ALJJyrA42C69RSIv8kIn1hq0esIWhWAhykfp5WWjV4IQ-wzStt5V5mzQhwxg5LNS_y8s-WPguGTpw2uJ6M6K2d6z3EVwLgwDv9xEgtfXtsWYmiyrD7SPy6lX0MqcOnkjzXiUF_wdbSEjDIATQz1agkP28RTDco1Vuc8j_ubWJbdK10qTMHMntjS7VnZ5J5Ed2k0PDCWoPxVZKFdlkA40KwUYyTF4qUSZ3_dKcfbOpxRe5q3vKleoIiaE-zCSETQbE1P6',
  wideVenue:
    'https://lh3.googleusercontent.com/aida/ALJJyrBu6owDx3ZW3OJGiq9AmJ8guc71R_f--sioxQPRXzm9d2qF1AsZt5QtZutJFyt0tcH-JZEv8e4JQNYakE9R4tV3FLEQWXA9LGkU9Ecg6q7lHf7EuwwdsWsk41Xpn8nGqx3cOQpqG5JyytWwGrsVDoE9Gc967f2FsakaShCAmOC1nvUgbx1E9GrlqjhglioPOtcfmenAymwsrmKOfxEyqnu8_V4EUVomnKKGdXjTbtPY6XH1SIMZUJ5GZA',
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
