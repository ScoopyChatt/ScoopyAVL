import React, { useRef, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { toast } from 'sonner';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, MapPin } from 'lucide-react';
import { newEventId, getFbp, getFbc, trackPixel } from '@/lib/metaPixel.js';
import { suggestAddresses, addressDetails } from '@/lib/addressAutocomplete.js';
import { isValidUsPhone, PHONE_ERROR, formatUsPhone, emailTypoSuggestion } from '@/utils/contactValidation.js';

// Same flow as scoopychatt.com's quote form (ported Dec 12, 2026): zip check first,
// tap-to-pick plan and dog count, instant price, then priced plans go straight to /book
// to pick a start date. Custom requests collect the address and send the request.

const PHONE = '828-844-8060';
const PHONE_TEL = '+18288448060';

// Tony's service area (Dec 1, 2026): within about 15-20 miles / 25 minutes of Arden
// (8 Loop Rd, 28704), plus 28804 and 28787 (Tony, Dec 24, 2026). Keep in step with src/lib/routeDays.js, the Zapier booking
// workflow and the Make Meta-lead scenario. Service days are Tuesday and Friday.
const SERVICE_AREA = {
  '28704': { area: 'Arden', day: null },
  '28732': { area: 'Fletcher', day: null },
  '28803': { area: 'South Asheville / Biltmore Forest', day: null },
  '28801': { area: 'Downtown Asheville', day: null },
  '28804': { area: 'North Asheville', day: null },
  '28805': { area: 'East Asheville', day: null },
  '28806': { area: 'West Asheville', day: null },
  '28730': { area: 'Fairview', day: null },
  '28759': { area: 'Mills River', day: null },
  '28758': { area: 'Mountain Home', day: null },
  '28742': { area: 'Horse Shoe', day: null },
  '28731': { area: 'Flat Rock', day: null },
  '28791': { area: 'Hendersonville', day: null },
  '28792': { area: 'Hendersonville', day: null },
  '28787': { area: 'Weaverville', day: null },
};

// Map a service zip to the city Google will append to a formatted address.
function cityForZip(zip) {
  const entry = SERVICE_AREA[zip];
  if (!entry || !entry.area) return null;
  const area = entry.area;
  if (area === 'Asheville' || /^(Downtown|South|North|East|West)\b/.test(area)) {
    return 'Asheville';
  }
  return area;
}

// Strip a trailing zip, state or city off whatever the customer typed or pasted,
// leaving just the street portion (Jobber rejects a street1 with city/state/zip in it).
function sanitizeStreetAddress(raw, zip) {
  if (!raw) return '';
  let s = String(raw).trim();
  s = s.replace(/,?\s*(USA|United States)\.?$/i, '').trim();
  if (zip) {
    s = s.replace(new RegExp(',?\\s*' + zip + '(?:-\\d{4})?$'), '').trim();
  }
  s = s.replace(/,?\s*\d{5}(?:-\d{4})?$/, '').trim();
  s = s.replace(/,?\s*(NC|N\.C\.)$/i, '').trim();
  const city = cityForZip(zip);
  if (city) {
    const escaped = city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    s = s.replace(new RegExp(',?\\s*' + escaped + '$', 'i'), '').trim();
  }
  return s.replace(/[.,\s]+$/, '').trim();
}

const WEBHOOK_URL =
  import.meta.env.VITE_QUOTE_WEBHOOK_URL ||
  'https://hook.us2.make.com/qstmqg51xqw9rdqddepjn5fraipn18gg';

// Tony's prices. Take-away stays available on one-time cleanups (see BookPage, #17).
const PRICING = {
  'weekly': { base: 20, extra: 2, cadence: '/ visit', note: 'weekly service' },
  'twice-weekly': { base: 18, extra: 1, cadence: '/ visit', note: 'twice-weekly service' },
  'biweekly': { base: 33, extra: 3, cadence: '/ visit', note: 'every-other-week service' },
  'onetime': { base: 85, extra: 15, inc: 3, cadence: 'one-time', note: 'a one-time cleanup' },
};

// What the customer sees. "Bi-weekly" is avoided because many people read it as twice a week.
const SERVICE_OPTIONS = [
  ['twice-weekly', 'Twice-a-Week Service'],
  ['weekly', 'Weekly Service'],
  ['biweekly', 'Every-Other-Week Service'],
  ['onetime', 'One-Time Cleanup'],
  ['custom', 'Custom Service'],
];

// Exact values the Make/Zapier path already expects. Do not rename.
const SERVICE_LABELS = {
  'weekly': 'Weekly Pet Waste Removal',
  'twice-weekly': 'Twice-Weekly Pet Waste Removal',
  'biweekly': 'Bi-Weekly Pet Waste Removal',
  'onetime': 'One-Time Yard Cleanup',
};

function computeQuote(serviceType, dogs, takeAway) {
  const p = PRICING[serviceType];
  const n = parseInt(dogs, 10) || 1;
  if (!p || n > 8) return { price: null };
  const inc = p.inc || 1;
  const price = p.base + Math.max(0, n - inc) * p.extra + (takeAway ? 5 : 0);
  return { price, cadence: p.cadence, note: p.note, takeAway: !!takeAway };
}

const formSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters'),
  email: z.string().email('Please enter a valid email address'),
  phone: z.string().refine(isValidUsPhone, PHONE_ERROR),
  serviceZipCode: z.string().regex(/^\d{5}$/, 'Must be a valid 5-digit zip code'),
  serviceType: z.string().min(1, 'Please select a service type'),
  numberOfDogs: z.string().min(1, 'Please select the number of dogs'),
  additionalNotes: z.string().optional(),
});

const BOOKABLE_PLAN = { weekly: 'weekly', biweekly: 'biweekly', onetime: 'onetime', 'twice-weekly': 'twiceweekly' };

const QuoteForm = ({ source = 'scoopyavl.com/quote' }) => {
  const navigate = useNavigate();
  const honeypotRef = useRef(null);
  const [quote, setQuote] = useState(null);
  const resultRef = useRef(null);
  useEffect(() => {
    if (quote) {
      resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [quote]);
  const [takeAway, setTakeAway] = useState(false);
  const [manyDogs, setManyDogs] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [addressMissing, setAddressMissing] = useState(false);
  const [addressZipNote, setAddressZipNote] = useState('');
  const addressInputRef = useRef(null);
  // Guards the final buttons so a double-click only sends once.
  const startSentRef = useRef(false);
  const [starting, setStarting] = useState(false);

  const [streetAddress, setStreetAddress] = useState('');
  const [addressSuggestions, setAddressSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [suggestionsLoading, setSuggestionsLoading] = useState(false);
  const addressFieldRef = useRef(null);
  const skipNextAutocompleteRef = useRef(false);

  const form = useForm({
    resolver: zodResolver(formSchema),
    mode: 'onChange',
    defaultValues: {
      name: '',
      email: '',
      phone: '',
      serviceZipCode: '',
      serviceType: '',
      numberOfDogs: '',
      additionalNotes: '',
    },
  });

  const { isSubmitting } = form.formState;

  const zipValue = form.watch('serviceZipCode');
  const isCompleteZip = (zipValue || '').length === 5;
  const areaEntry = isCompleteZip ? SERVICE_AREA[zipValue] : undefined;
  const matchedArea = areaEntry ? areaEntry.area : undefined;
  const matchedDay = areaEntry ? areaEntry.day : null;

  const sanitizedStreetAddress = sanitizeStreetAddress(streetAddress, zipValue);
  const isAddressValid = sanitizedStreetAddress.length >= 5;
  const addressWasTrimmed = sanitizedStreetAddress && sanitizedStreetAddress !== streetAddress.trim();

  // The price card repeats what the person picked.
  const quoteSummary = () => {
    const v = form.getValues();
    const plan = ((SERVICE_OPTIONS.find(([val]) => val === v.serviceType) || [])[1] || 'Pet waste removal').replace(/ Service$/, '');
    const dogs = parseInt(v.numberOfDogs, 10) || 1;
    return plan + ', ' + dogs + (dogs === 1 ? ' dog' : ' dogs') + (quote?.takeAway ? ', with haul-away' : '') + '.';
  };
  const changeTakeAway = (checked) => {
    setTakeAway(checked);
    const v = form.getValues();
    setQuote(computeQuote(v.serviceType, v.numberOfDogs, checked));
  };

  // Address autocomplete for custom requests (priced plans enter it on /book).
  useEffect(() => {
    if (skipNextAutocompleteRef.current) {
      skipNextAutocompleteRef.current = false;
      setSuggestionsLoading(false);
      return;
    }
    const query = streetAddress.trim();
    if (query.length < 4) {
      setAddressSuggestions([]);
      setSuggestionsLoading(false);
      return;
    }
    const controller = new AbortController();
    setSuggestionsLoading(true);
    const timer = setTimeout(async () => {
      try {
        const list = await suggestAddresses(query, controller.signal);
        setAddressSuggestions(list);
        setShowSuggestions(true);
      } catch (err) {
        if (err.name !== 'AbortError') setAddressSuggestions([]);
      } finally {
        if (!controller.signal.aborted) setSuggestionsLoading(false);
      }
    }, 300);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [streetAddress]);

  useEffect(() => {
    const handler = (e) => {
      if (addressFieldRef.current && !addressFieldRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Warn if the picked address's zip differs from the quoted zip or is outside the area.
  const checkAddressZip = async (placeId) => {
    setAddressZipNote('');
    try {
      const d = await addressDetails(placeId);
      const placeZip = d && d.zip;
      if (!placeZip) return;
      const quotedZip = form.getValues('serviceZipCode');
      if (!SERVICE_AREA[placeZip]) {
        setAddressZipNote('That address looks like it is in zip ' + placeZip + ', which is outside our service area. Please double-check it, or call or text ' + PHONE + '.');
      } else if (placeZip !== quotedZip) {
        setAddressZipNote('That address looks like it is in zip ' + placeZip + ', not ' + quotedZip + '. Please double-check it.');
      }
    } catch (err) {
      console.error('Address zip check error:', err);
    }
  };

  const selectAddressSuggestion = (s) => {
    skipNextAutocompleteRef.current = true;
    setStreetAddress(s.mainText);
    setAddressSuggestions([]);
    setShowSuggestions(false);
    setAddressMissing(false);
    checkAddressZip(s.placeId);
  };

  // Conversion events, fired when the person commits (Pick my start date / Request my quote).
  const fireLead = (value, eventId) => {
    trackPixel('Lead', value ? { value, currency: 'USD' } : {}, eventId);
    trackPixel('Schedule', {}, newEventId());
    // Google Ads conversion: GTM-P7C595MM fires "Google Ads - Quote Form Submit" on this event.
    if (typeof window !== 'undefined') {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push({ event: 'quote_form_submit', value: value || 25, currency: 'USD' });
    }
  };

  // Priced plans: straight to /book, which asks for the street and a Tuesday/Friday start
  // and sends the booking to Tony's Jobber. Same as scoopychatt.com.
  const goToBooking = () => {
    if (startSentRef.current) return;
    const v = form.getValues();
    const plan = BOOKABLE_PLAN[v.serviceType];
    if (!plan || !quote || !quote.price) return;
    startSentRef.current = true;
    const leadEventId = newEventId();
    fireLead(quote.price, leadEventId);
    const quoteTakeAway = quote.takeAway === true;
    const parts = String(v.name || '').trim().split(/\s+/);
    const webLead = {
      first_name: parts[0] || '', last_name: parts.slice(1).join(' '),
      email: v.email, phone: v.phone, plan, dogs: parseInt(v.numberOfDogs, 10) || 1,
      zip: v.serviceZipCode, price: quote.price - (quoteTakeAway ? 5 : 0), take_away: quoteTakeAway,
      street: '', lead_ref: leadEventId,
      service_type: v.serviceType, service_label: SERVICE_LABELS[v.serviceType] || '',
      source, event_id: leadEventId, fbp: getFbp(), fbc: getFbc(),
    };
    try { sessionStorage.setItem('scoopy_avl_web_lead', JSON.stringify(webLead)); } catch { /* private mode */ }
    navigate('/book?src=web', { state: { webLead } });
  };

  // Custom requests: collect the address and send the request so Tony can price it.
  const requestCustomQuote = async () => {
    if (!isAddressValid) {
      setAddressMissing(true);
      addressInputRef.current?.focus();
      return;
    }
    if (startSentRef.current) return;
    startSentRef.current = true;
    setStarting(true);
    const v = form.getValues();
    const entry = SERVICE_AREA[v.serviceZipCode];
    const leadEventId = newEventId();
    const readyPayload = {
      full_name: v.name, email: v.email, phone: v.phone,
      service_zip: v.serviceZipCode, service_type: v.serviceType,
      street_address: sanitizedStreetAddress,
      number_of_dogs: parseInt(v.numberOfDogs, 10),
      additional_notes: v.additionalNotes || '',
      service_area: entry ? entry.area : '',
      route_day: entry && entry.day ? entry.day : '',
      quoted_price: '', base_price: '', takeaway_fee: 0,
      service_label: 'Custom Pet Waste Removal Service',
      ready_to_book: true, lead_stage: 'Ready to Book', take_away: 'No', company_website: '',
      source, submitted_at: new Date().toISOString(),
      page_url: typeof window !== 'undefined' ? window.location.href : '',
      event_id: leadEventId, event_name: 'Lead', fbp: getFbp(), fbc: getFbc(),
    };
    try {
      await fetch(WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(readyPayload),
      });
    } catch (error) { console.error(error); }
    fireLead(undefined, leadEventId);
    navigate('/thank-you');
  };

  const onSubmit = async (values) => {
    // Service-area gate: reject out-of-area zips before submitting
    if (!SERVICE_AREA[values.serviceZipCode]) {
      // Save the lead anyway so the CRM can send one waitlist text and email.
      if (!(honeypotRef.current && honeypotRef.current.value)) {
        fetch(WEBHOOK_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            full_name: values.name, email: values.email, phone: values.phone,
            service_zip: values.serviceZipCode, service_type: values.serviceType,
            number_of_dogs: parseInt(values.numberOfDogs, 10), lead_stage: 'Out of Area',
            in_service_area: false, company_website: '', source,
            page_url: typeof window !== 'undefined' ? window.location.href : '',
            submitted_at: new Date().toISOString(),
          }),
        }).catch(() => {});
      }
      alert("Sorry - Scoopy Doo AVL is not in your service area yet. We currently serve Arden, Fletcher, North, South, East, West and Downtown Asheville, Weaverville, Fairview, Mills River, Flat Rock and Hendersonville. We've added you to our waitlist and will text you if that changes. If you think this is a mistake, please call or text us at " + PHONE + '.');
      return;
    }
    // Honeypot: real people never fill this. If it has a value, drop silently.
    if (honeypotRef.current && honeypotRef.current.value) {
      form.reset();
      navigate('/thank-you');
      return;
    }

    const computedQuote = computeQuote(values.serviceType, values.numberOfDogs, takeAway);
    const quoteEventId = newEventId();
    const payload = {
      full_name: values.name,
      email: values.email,
      phone: values.phone,
      service_zip: values.serviceZipCode,
      service_type: values.serviceType,
      number_of_dogs: parseInt(values.numberOfDogs, 10),
      additional_notes: values.additionalNotes || '',
      quoted_price: computedQuote.price,
      lead_stage: 'New Website Lead',
      take_away: computedQuote.takeAway ? 'Yes (+$5/visit)' : 'No',
      service_area: SERVICE_AREA[values.serviceZipCode].area,
      route_day: SERVICE_AREA[values.serviceZipCode].day || '',
      in_service_area: true,
      company_website: '',
      source,
      page_url: typeof window !== 'undefined' ? window.location.href : '',
      submitted_at: new Date().toISOString(),
      event_id: quoteEventId, event_name: 'InitiateCheckout', fbp: getFbp(), fbc: getFbc(),
    };

    try {
      const response = await fetch(WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        throw new Error('Request failed with status ' + response.status);
      }
      startSentRef.current = false;
      setQuote(computedQuote);
      // Strong intent, not the conversion. Lead fires on the final step.
      trackPixel(
        'InitiateCheckout',
        computedQuote.price ? { value: computedQuote.price, currency: 'USD' } : {},
        quoteEventId
      );
      toast.success(computedQuote.price ? 'Got it - here is your instant price!' : 'Got it!');
    } catch (error) {
      console.error('Submission error:', error);
      toast.error('Connection failed. Please call or text us at ' + PHONE + '.');
    }
  };

  const FIELD_NAMES = { serviceZipCode: 'zip code', serviceType: 'service type', numberOfDogs: 'number of dogs', name: 'name', phone: 'phone', email: 'email' };
  const onError = (errors) => {
    const missing = Object.keys(FIELD_NAMES).filter((k) => errors[k]).map((k) => FIELD_NAMES[k]);
    toast.error(missing.length ? 'Please check: ' + missing.join(', ') + '.' : 'Please fill in all required fields correctly.');
  };

  if (quote) {
    const entry = SERVICE_AREA[form.getValues('serviceZipCode')];
    const priced = !!quote.price && !!BOOKABLE_PLAN[form.getValues('serviceType')];
    return (
      <div className="space-y-6">
        <div className="rounded-2xl border border-accent/30 bg-accent/10 p-6 text-center">
          {quote.price ? (
            <>
              <p className="text-sm font-medium text-muted-foreground mb-1">Your instant price</p>
              <p ref={resultRef} className="text-4xl font-bold text-foreground">{'$' + quote.price}<span className="text-lg font-medium text-muted-foreground"> {quote.cadence}</span></p>
              <p className="text-sm text-muted-foreground mt-2">
                {quoteSummary()}{' '}
                <button type="button" onClick={() => setQuote(null)} className="font-semibold text-primary hover:underline">Edit</button>
              </p>
              {entry && (
                <p className="text-sm text-muted-foreground mt-1">{entry.day ? 'Our trucks are in ' + entry.area + ' on ' + entry.day + 's.' : 'We service ' + entry.area + '.'}</p>
              )}
              <label className="mt-3 flex items-start gap-3 rounded-lg border border-border bg-card p-3 text-left cursor-pointer">
                <input type="checkbox" checked={takeAway} onChange={(e) => changeTakeAway(e.target.checked)} className="mt-1 h-4 w-4 accent-orange-500" />
                <span className="text-sm text-foreground">Haul the waste away for me <span className="font-semibold">(+$5 per visit)</span>. Otherwise we double-bag it and leave it in your bin.</span>
              </label>
              <p className="text-xs text-muted-foreground mt-3">Most yards start the same week. A one-time initial cleanup may apply for very overgrown yards. We will confirm before your first visit.</p>
            </>
          ) : (
            <>
              <p ref={resultRef} className="text-xl font-semibold text-foreground">We will put together a custom quote for you.</p>
              <p className="text-sm text-muted-foreground mt-2">Add your street address below and we will get back to you with a price.</p>
            </>
          )}
        </div>
        {priced ? (
          <Button onClick={goToBooking} className="w-full bg-primary text-primary-foreground hover:bg-primary/90 transition-all duration-200 active:scale-[0.98] h-12 text-base">Pick my start date</Button>
        ) : (
          <>
            <div className="text-left relative" ref={addressFieldRef}>
              <label className="mb-1 block text-sm font-medium text-foreground">Street Address *</label>
              <input
                type="text"
                required
                autoComplete="off"
                value={streetAddress}
                ref={addressInputRef}
                aria-invalid={addressMissing}
                onChange={(e) => { setStreetAddress(e.target.value); setAddressZipNote(''); setAddressMissing(false); }}
                onFocus={() => { if (addressSuggestions.length) setShowSuggestions(true); }}
                placeholder="Start typing your address..."
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground"
              />
              {showSuggestions && (suggestionsLoading || addressSuggestions.length > 0) && (
                <div className="absolute z-10 mt-1 w-full rounded-md border border-input bg-background shadow-lg overflow-hidden">
                  {suggestionsLoading && addressSuggestions.length === 0 ? (
                    <div className="px-3 py-2 text-sm text-muted-foreground">Searching...</div>
                  ) : (
                    addressSuggestions.map((s) => (
                      <button
                        type="button"
                        key={s.placeId}
                        onClick={() => selectAddressSuggestion(s)}
                        className="flex w-full flex-col items-start px-3 py-2 text-left text-sm hover:bg-accent/10 transition-colors"
                      >
                        <span className="text-foreground">{s.mainText}</span>
                        {s.secondaryText ? <span className="text-xs text-muted-foreground">{s.secondaryText}</span> : null}
                      </button>
                    ))
                  )}
                </div>
              )}
              <p className="mt-1 text-xs text-muted-foreground">Pick your address from the dropdown, or type the street number and name only. It is not shared or used for anything else.</p>
              {addressMissing ? (
                <p className="mt-1 text-sm font-medium text-destructive">Enter your street address so we can price your yard.</p>
              ) : null}
              {addressZipNote ? (
                <p className="mt-1 text-sm font-medium text-orange-700 dark:text-orange-300">{addressZipNote}</p>
              ) : null}
              {addressWasTrimmed ? (
                <p className="mt-1 text-xs text-muted-foreground">We'll use: <span className="font-medium text-foreground">{sanitizedStreetAddress}</span></p>
              ) : null}
            </div>
            <Button onClick={requestCustomQuote} disabled={starting} className="w-full bg-primary text-primary-foreground hover:bg-primary/90 transition-all duration-200 active:scale-[0.98] h-12 text-base disabled:opacity-70">{starting ? 'Sending...' : 'Request my quote'}</Button>
          </>
        )}
        <button type="button" onClick={() => setQuote(null)} className="w-full text-sm text-muted-foreground hover:text-foreground transition-colors">Back to edit my details</button>
      </div>
    );
  }

  const choiceClass = (selected) =>
    'rounded-xl border-2 px-3 py-3 text-left transition-colors ' +
    (selected ? 'border-primary bg-primary/10 text-foreground' : 'border-border bg-background text-foreground hover:border-primary/50');

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit, onError)} className="space-y-6">
        {/* Honeypot - hidden from humans; bots fill it and get dropped */}
        <input ref={honeypotRef} type="text" name="company_website" tabIndex={-1} autoComplete="off" aria-hidden="true" className="hidden" />

        {/* Zip first: the "yes, we serve you" answer comes before any personal details. */}
        <FormField
          control={form.control}
          name="serviceZipCode"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Service Zip Code *</FormLabel>
              <FormControl>
                <Input inputMode="numeric" maxLength={5} placeholder="e.g. 28704" className="text-foreground md:max-w-xs" {...field} />
              </FormControl>
              <FormMessage />
              <AnimatePresence mode="wait">
                {isCompleteZip && matchedArea && (
                  <motion.p key="matched" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2 }} className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <CheckCircle2 className="h-4 w-4 flex-shrink-0 text-accent" />
                    <span>{'We serve ' + matchedArea + (matchedDay ? '. Trucks there on ' + matchedDay + 's.' : '.')}</span>
                  </motion.p>
                )}
                {isCompleteZip && !matchedArea && (
                  <motion.p key="unmatched" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.2 }} className="flex items-start gap-2 text-sm text-muted-foreground">
                    <MapPin className="mt-0.5 h-4 w-4 flex-shrink-0 text-primary" />
                    <span>That zip is outside our service area right now. If you think we should reach you, call or text <a href={'tel:' + PHONE_TEL} className="font-semibold text-primary hover:underline">{PHONE}</a>.</span>
                  </motion.p>
                )}
              </AnimatePresence>
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="serviceType"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Service Type *</FormLabel>
              <div role="radiogroup" className="grid grid-cols-2 gap-3">
                {SERVICE_OPTIONS.map(([value, label]) => (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={field.value === value}
                    key={value}
                    onClick={() => field.onChange(value)}
                    className={choiceClass(field.value === value)}
                  >
                    <span className="block text-sm font-semibold">{label.replace(/ Service$/, '')}</span>
                    <span className="block text-xs text-muted-foreground">
                      {PRICING[value] ? 'From $' + PRICING[value].base + (value === 'onetime' ? '' : ' / visit') : 'We price it for you'}
                    </span>
                  </button>
                ))}
              </div>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={form.control}
          name="numberOfDogs"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Number of Dogs *</FormLabel>
              <div role="radiogroup" className="grid grid-cols-5 gap-2 sm:grid-cols-9">
                {['1', '2', '3', '4', '5', '6', '7', '8'].map((num) => (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={!manyDogs && field.value === num}
                    key={num}
                    onClick={() => { setManyDogs(false); field.onChange(num); }}
                    className={choiceClass(!manyDogs && field.value === num) + ' text-center font-semibold'}
                  >
                    {num}
                  </button>
                ))}
                <button
                  type="button"
                  role="radio"
                  aria-checked={manyDogs}
                  onClick={() => { setManyDogs(true); field.onChange(''); }}
                  className={choiceClass(manyDogs) + ' text-center font-semibold'}
                >
                  9+
                </button>
              </div>
              {manyDogs ? (
                <p className="text-sm text-muted-foreground">
                  For 9 or more dogs, call or text <a href={'tel:' + PHONE_TEL} className="font-semibold text-primary hover:underline">{PHONE}</a> and we will price your yard for you.
                </p>
              ) : <FormMessage />}
            </FormItem>
          )}
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem className="md:col-span-2">
                <FormLabel>Full Name *</FormLabel>
                <FormControl>
                  <Input placeholder="Enter your full name" autoComplete="name" className="text-foreground" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="phone"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Phone Number *</FormLabel>
                <FormControl>
                  <Input
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="(828) 555-0100"
                    className="text-foreground"
                    {...field}
                    onChange={(e) => field.onChange(formatUsPhone(e.target.value))}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          <FormField
            control={form.control}
            name="email"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Email Address *</FormLabel>
                <FormControl>
                  <Input type="email" autoComplete="email" placeholder="your.email@example.com" className="text-foreground" {...field} />
                </FormControl>
                {emailTypoSuggestion(field.value) && (
                  <p className="text-sm text-muted-foreground">
                    {'Did you mean '}
                    <button type="button" className="font-semibold text-primary hover:underline" onClick={() => form.setValue('email', emailTypoSuggestion(field.value), { shouldValidate: true })}>
                      {emailTypoSuggestion(field.value)}
                    </button>
                    ?
                  </p>
                )}
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        {showNotes || form.getValues('additionalNotes') ? (
          <FormField
            control={form.control}
            name="additionalNotes"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Notes</FormLabel>
                <FormControl>
                  <Textarea placeholder="Gate code, yard size, anything we should know..." className="text-foreground resize-none" rows={3} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        ) : (
          <button type="button" onClick={() => setShowNotes(true)} className="text-sm font-semibold text-primary hover:underline">
            + Add a note (gate code, yard details)
          </button>
        )}

        {/* Always enabled: pressing it with something missing marks every missing field. */}
        <Button
          type="submit"
          disabled={isSubmitting}
          className="w-full bg-primary text-primary-foreground hover:bg-primary/90 transition-all duration-200 active:scale-[0.98] h-12 text-base disabled:opacity-70"
        >
          {isSubmitting ? 'Getting your price...' : 'See My Instant Price'}
        </Button>
      </form>
    </Form>
  );
};

export default QuoteForm;
