import { useState } from 'react';
import { Calendar, Copy } from 'lucide-react';
import { BookingSummaryCard } from '@/components/booking/BookingSummaryCard';
import { SlotGrid } from '@/components/booking/SlotGrid';
import { SlotLegend } from '@/components/booking/SlotLegend';
import { BowlingCelebrationVisual } from '@/components/cricket/BowlingCelebrationVisual';
import { BrandCrestSvg } from '@/components/cricket/BrandCrestSvg';
import { CricketBallMark } from '@/components/cricket/CricketBallMark';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Checkbox } from '@/components/ui/Checkbox';
import { Divider } from '@/components/ui/Divider';
import { FormField } from '@/components/ui/FormField';
import { IconButton } from '@/components/ui/IconButton';
import { Input } from '@/components/ui/Input';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { SectionHeading } from '@/components/ui/SectionHeading';
import { Select } from '@/components/ui/Select';
import {
  EmptyState,
  ErrorState,
  InlineAlert,
  LoadingIndicator,
  PreviewNoticeBanner,
} from '@/components/ui/StateFeedback';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Textarea } from '@/components/ui/Textarea';
import { PublicLayout } from '@/layouts/PublicLayout';
import { buildHourlySlotsFromHours, toggleContiguousSlot } from '@/utils/slots';

const PALETTE_SWATCHES = [
  { name: 'Turf Sage', hex: '#87947A', cls: 'bg-turf-sage text-on-turf-sage' },
  { name: 'Deep Pitch', hex: '#465442', cls: 'bg-deep-pitch text-on-deep-pitch' },
  { name: 'Moss Grey', hex: '#A6AD9A', cls: 'bg-moss-grey text-on-moss-grey' },
  { name: 'Warm Beige', hex: '#EAE5D8', cls: 'bg-warm-beige text-on-warm-beige' },
  { name: 'Boundary Sand', hex: '#C9BEA8', cls: 'bg-boundary-sand text-on-boundary-sand' },
  { name: 'Cricket Red', hex: '#B84438', cls: 'bg-cricket-red text-on-cricket-red' },
  { name: 'Ink', hex: '#292D27', cls: 'bg-ink text-on-ink' },
  { name: 'Muted Beige', hex: '#E3DDCE', cls: 'bg-muted-beige text-on-muted-beige' },
  { name: 'Input Beige', hex: '#DDD7C9', cls: 'bg-input-beige text-on-input-beige' },
];

/**
 * Internal development-only component showcase (Sprint 2).
 * Excluded from production builds and navigation.
 */
export function ComponentShowcasePage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedHours, setSelectedHours] = useState<number[]>([18, 19]);
  const [animateBowl, setAnimateBowl] = useState(false);

  const sampleSlots = buildHourlySlotsFromHours(15, 21, {
    16: { state: 'booked' },
    17: { state: 'locked' },
    20: { state: 'blocked' },
  });

  return (
    <PublicLayout>
      <div className="max-w-[1360px] w-full mx-auto px-4 md:px-8 py-10 space-y-10">
        <PreviewNoticeBanner message="Internal Sprint 2 Design System Showcase (dev-only route /_dev/showcase)." />

        <SectionHeading
          as="h1"
          eyebrow="Sprint 2 Design System"
          title="Tecton Turf Component Showcase"
          subtitle="Palette, typography, shared UI controls, booking primitives, and cricket visual elements."
        />

        {/* Palette */}
        <Card className="p-6 space-y-4" paperTexture>
          <h2 className="font-headline text-headline-md uppercase">Brand Palette</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {PALETTE_SWATCHES.map((swatch) => (
              <div
                key={swatch.name}
                className={`border border-boundary-sand rounded-sm p-3 ${swatch.cls}`}
              >
                <div className="font-label text-label-sm uppercase">{swatch.name}</div>
                <div className="font-mono text-mono-sm mt-1">{swatch.hex}</div>
              </div>
            ))}
          </div>
        </Card>

        {/* Typography */}
        <Card className="p-6 space-y-4">
          <h2 className="font-headline text-headline-md uppercase">Typography Scale</h2>
          <Divider />
          <p className="font-display text-display-lg-mobile md:text-display-lg uppercase">
            Display — Barlow Condensed Bold
          </p>
          <p className="font-headline text-headline-md uppercase">
            Headline — Condensed Editorial Section
          </p>
          <p className="font-body text-body-lg">
            Body Large — DM Sans readable match copy for desktop and mobile viewports.
          </p>
          <p className="font-mono text-mono-md">MONO — TT-2026-0842 · 18:00 – 20:00</p>
        </Card>

        {/* Buttons & Badges */}
        <Card className="p-6 space-y-6">
          <h2 className="font-headline text-headline-md uppercase">Buttons & Status Badges</h2>
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary">Book a Slot</Button>
            <Button variant="secondary">Explore the Turf</Button>
            <Button variant="outline" leftIcon={<Copy className="w-4 h-4" />}>
              Copy ID
            </Button>
            <Button variant="primary" loading>
              Processing
            </Button>
            <IconButton label="Pick date">
              <Calendar className="w-5 h-5" />
            </IconButton>
            <Button variant="outline" onClick={() => setModalOpen(true)}>
              Open Sample Modal
            </Button>
          </div>
          <Divider variant="crease" />
          <div className="flex flex-wrap gap-2.5">
            <StatusBadge tone="confirmed" />
            <StatusBadge tone="cancelled" />
            <StatusBadge tone="completed" />
            <StatusBadge tone="expired" />
            <StatusBadge tone="no_show" />
            <StatusBadge tone="available" />
            <StatusBadge tone="selected" />
            <StatusBadge tone="locked" />
            <StatusBadge tone="blocked" />
            <StatusBadge tone="cancelled_open" />
            <StatusBadge tone="online" />
            <StatusBadge tone="admin_manual" />
          </div>
        </Card>

        {/* Forms */}
        <Card className="p-6 space-y-4">
          <h2 className="font-headline text-headline-md uppercase">Form Controls</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <FormField id="sc-mobile" label="Mobile Number" required hint="10-digit number">
              <Input id="sc-mobile" mono placeholder="9820144821" />
            </FormField>
            <FormField id="sc-status" label="Booking Status">
              <Select id="sc-status">
                <option>Confirmed</option>
                <option>Cancelled</option>
              </Select>
            </FormField>
            <FormField id="sc-notes" label="Notes" error="Sample validation message">
              <Textarea id="sc-notes" hasError placeholder="Maintenance or block reason" />
            </FormField>
            <div className="flex items-end">
              <Checkbox id="sc-agree" label="Consecutive hours only" defaultChecked />
            </div>
          </div>
        </Card>

        {/* Booking Primitives */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-7 p-6 space-y-4">
            <h2 className="font-headline text-headline-md uppercase">Slot Grid Primitive</h2>
            <SlotLegend />
            <SlotGrid
              slots={sampleSlots}
              selectedHours={selectedHours}
              onToggleSlot={(hour) =>
                setSelectedHours((prev) => toggleContiguousSlot(prev, hour))
              }
            />
          </Card>
          <Card className="lg:col-span-5 p-6 space-y-4" emphasized>
            <h2 className="font-headline text-headline-md uppercase">Summary Card</h2>
            <BookingSummaryCard date="2026-12-08" selectedHours={selectedHours} />
          </Card>
        </div>

        {/* Cricket Visuals & Feedback */}
        <Card className="p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <BrandCrestSvg />
              <CricketBallMark size="md" animated />
              <h2 className="font-headline text-headline-md uppercase">Cricket Visual Foundation</h2>
            </div>
            <Button variant="secondary" onClick={() => setAnimateBowl((v) => !v)}>
              {animateBowl ? 'Reset Bowling Preview' : 'Preview Bowling Motion'}
            </Button>
          </div>
          <BowlingCelebrationVisual animate={animateBowl} statusLabel="PREVIEW" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <LoadingIndicator />
            <EmptyState
              title="No Records Found"
              description="Adjust filters or search criteria to inspect matching turf bookings."
            />
            <ErrorState message="Sample error state for failed availability fetch." />
          </div>
          <InlineAlert tone="success">Sample feedback alert banner.</InlineAlert>
        </Card>
      </div>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Sample Modal Dialog"
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Close
            </Button>
            <Button variant="primary" onClick={() => setModalOpen(false)}>
              Confirm
            </Button>
          </>
        }
      >
        <p className="font-body text-body-md">
          Reusable modal wrapper supporting keyboard Escape, backdrop click, and mobile scroll.
        </p>
      </ModalDialog>
    </PublicLayout>
  );
}
