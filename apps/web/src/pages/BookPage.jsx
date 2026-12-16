import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Phone, CalendarDays, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import SEOHead from '@/components/SEOHead.jsx';
import { startDateGroups, inServiceArea, dayCodeOf, DAY_NAME, prettyDate } from '@/lib/routeDays.js';
import { suggestAddresses, addressDetails } from '@/lib/addressAutocomplete.js';

// Make webhook for the booking page (scenario "Scoopy Doo AVL - Booking page"):
// action=lookup reads a Meta lead's plan and price; action=book sends the booking on to
// the Zapier "Scoopy Doo AVL - Online booking to Jobber" workflow, which creates the job.
export const BOOKING_URL = import.meta.env.VITE_BOOKING_WEBHOOK_URL || 'https://hook.us2.make.com/tkqxmslmu9igkgvxxq9gussr2xs329ms';

// Quote-form Make webhook, for the "Ready to Book" record after a web booking.
const QUOTE_WEBHOOK_URL = import.meta.env.VITE_QUOTE_WEBHOOK_URL || 'https://hook.us2.make.com/qstmqg51xqw9rdqddepjn5fraipn18gg';

const PHONE = '828-844-8060';
const PHONE_TEL = '+18288448060';

const PLAN_LABEL = {
  weekly: 'Weekly',
  biweekly: 'Every other week',
  onetime: 'One-time cleanup',
  twiceweekly: 'Twice a week',
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const phoneDigits = v => {
  const d = String(v || '').replace(/\D/g, '');
  return d.length === 11 && d.startsWith('1') ? d.slice(1) : d;
};
const prettyPhone = v => {
  const d = phoneDigits(v);
  return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : String(v || '');
};

function planText(lead) {
  const dogs = Number(lead.dogs) || 1;
  return [PLAN_LABEL[lead.plan] || lead.plan, `${dogs} dog${dogs > 1 ? 's' : ''}`].join(', ');
}

const Shell = ({ children }) => (
  <>
    <SEOHead path="/book" noindex={true} />
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-primary/5 via-background to-accent/5">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-xl items-center justify-between px-4 py-2">
          <Link to="/" aria-label="Scoopy Doo AVL home">
            <img src="/logo-scoopy-asheville.png" alt="Scoopy Doo AVL pet waste removal logo" className="h-12 w-auto" />
          </Link>
          <a href={`tel:${PHONE_TEL}`} className="inline-flex items-center gap-2 rounded-xl bg-foreground px-4 py-2 text-sm font-bold text-background">
            <Phone className="h-4 w-4" />
            {PHONE}
          </a>
        </div>
      </header>
      <main className="flex-1 px-4 py-8">
        <div className="mx-auto max-w-xl bg-card rounded-3xl shadow-xl p-6 md:p-8 border border-border/50">{children}</div>
      </main>
    </div>
  </>
);

const BookPage = () => {
  const [params] = useSearchParams();
  const location = useLocation();
  const leadId = (params.get('l') || '').trim();
  // Website leads arrive from the quote form with their details in the page state
  // (or sessionStorage after a refresh) instead of a Meta lead id.
  const webLead = useMemo(() => {
    if (leadId || params.get('src') !== 'web') return null;
    if (location.state && location.state.webLead) return location.state.webLead;
    try { return JSON.parse(sessionStorage.getItem('scoopy_avl_web_lead') || 'null'); } catch { return null; }
  }, [leadId, params, location.state]);
  // Website leads who left the quote form get a CRM link (?c=<contact id>); the booking
  // webhook looks the contact up and the page then books them as a website lead.
  const contactId = leadId || webLead ? '' : (params.get('c') || '').trim();
  const [contactLead, setContactLead] = useState(null);
  const webSrc = webLead || contactLead;
  const isWeb = !!webSrc;
  const isTest = leadId.startsWith('test-') || (isWeb && String(webSrc.first_name || '').toUpperCase().startsWith('ZZTEST'));

  const [lead, setLead] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [street, setStreet] = useState('');
  const [zip, setZip] = useState('');
  const [city, setCity] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const skipLookupRef = useRef(false);
  const streetBoxRef = useRef(null);
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [takeAway, setTakeAway] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState('');
  const [done, setDone] = useState(null);

  useEffect(() => {
    if (webLead) {
      setLead({ ok: true, ...webLead });
      setEmail(String(webLead.email || '').trim());
      setPhone(prettyPhone(webLead.phone));
      setZip(String(webLead.zip || '').slice(0, 5));
      if (webLead.street) { skipLookupRef.current = true; setStreet(webLead.street); }
      setTakeAway(webLead.take_away === true);
      return;
    }
    if (!leadId && !contactId) { setLoadError('missing'); return; }
    let cancelled = false;
    const lookupUrl = leadId
      ? `${BOOKING_URL}?action=lookup&l=${encodeURIComponent(leadId)}`
      : `${BOOKING_URL}?action=lookup_contact&c=${encodeURIComponent(contactId)}`;
    fetch(lookupUrl)
      .then(r => r.json())
      .then(data => {
        if (cancelled) return;
        if (!data || !data.ok) { setLoadError('notfound'); return; }
        if (contactId) setContactLead({ ...data, lead_ref: `ghl-${contactId}` });
        setLead(data);
        setEmail(String(data.email || '').trim());
        setPhone(prettyPhone(data.phone));
        setZip(String(data.zip || '').slice(0, 5));
        setTakeAway(data.take_away === true || data.take_away === 'yes' || data.take_away === 'true');
        if (data.street) { skipLookupRef.current = true; setStreet(String(data.street)); }
      })
      .catch(() => { if (!cancelled) setLoadError('notfound'); });
    return () => { cancelled = true; };
  }, [leadId, webLead, contactId]);

  // Address suggestions as they type.
  useEffect(() => {
    if (skipLookupRef.current) { skipLookupRef.current = false; return; }
    const q = street.trim();
    if (q.length < 4) { setSuggestions([]); return; }
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      suggestAddresses(q, ctrl.signal)
        .then(list => { setSuggestions(list); setShowSuggestions(list.length > 0); })
        .catch(() => {});
    }, 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [street]);

  useEffect(() => {
    const close = e => { if (streetBoxRef.current && !streetBoxRef.current.contains(e.target)) setShowSuggestions(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('touchstart', close); };
  }, []);

  const pickSuggestion = async s => {
    skipLookupRef.current = true;
    setStreet(s.mainText);
    setSuggestions([]);
    setShowSuggestions(false);
    try {
      const d = await addressDetails(s.placeId);
      if (!d) return;
      if (d.street && d.street !== s.mainText) { skipLookupRef.current = true; setStreet(d.street); }
      if (/^\d{5}$/.test(d.zip)) setZip(d.zip);
      if (d.city) setCity(d.city);
    } catch { /* keep what they picked */ }
  };

  const plan = lead?.plan;
  const canPickDate = inServiceArea(zip);
  const groups = useMemo(() => (canPickDate ? startDateGroups(zip, 3) : []), [zip, canPickDate]);
  const allDates = groups.flatMap(g => g.dates);

  useEffect(() => { if (date && !allDates.includes(date)) setDate(''); }, [allDates, date]);

  const recurring = plan === 'weekly' || plan === 'biweekly' || plan === 'twiceweekly';
  const freeFirst = plan === 'weekly' || plan === 'twiceweekly';
  const price = (Number(lead?.price) || 0) + (takeAway ? 5 : 0);
  const emailOk = EMAIL_RE.test(email.trim());
  const phoneOk = phoneDigits(phone).length === 10;
  const ready = street.trim().length >= 5 && /^\d{5}$/.test(zip) && (!canPickDate || !!date) && emailOk && phoneOk;
  const dayCode = date ? dayCodeOf(date) : '';
  const everyLine = !date ? '' : plan === 'weekly' ? `We'll be there every ${DAY_NAME[dayCode]}.`
    : plan === 'biweekly' ? `We'll be there every other ${DAY_NAME[dayCode]}.`
    : plan === 'twiceweekly' ? "We'll be there every Tuesday and Friday." : '';

  const book = async () => {
    if (!ready || sending) return;
    setSending(true);
    setSendError('');
    try {
      const fields = {
        action: 'book', l: leadId, street: street.trim(), city, zip, start_date: canPickDate ? date : '', notes: notes.trim(),
        take_away: takeAway ? 'yes' : 'no',
        email: email.trim().toLowerCase(), phone: phoneDigits(phone),
      };
      if (isWeb) {
        Object.assign(fields, {
          source: 'website', first_name: webSrc.first_name || '', last_name: webSrc.last_name || '',
          plan: plan || '', dogs: String(webSrc.dogs || 1), lead_ref: webSrc.lead_ref || '',
        });
      }
      const res = await fetch(BOOKING_URL, { method: 'POST', body: new URLSearchParams(fields) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) throw new Error('not ok');
      if (webLead) {
        // Same "Ready to Book" record the quote form used to send before /book (GHL stage +
        // lead email). Sent here now, with the street, like scoopychatt.com.
        const ready = {
          full_name: [webLead.first_name, webLead.last_name].filter(Boolean).join(' '),
          email: email.trim().toLowerCase(), phone: phoneDigits(phone),
          service_zip: zip, service_type: webLead.service_type || '', street_address: street.trim(),
          number_of_dogs: Number(webLead.dogs) || 1, quoted_price: price, base_price: Number(webLead.price) || 0,
          takeaway_fee: takeAway ? 5 : 0, service_label: webLead.service_label || '',
          ready_to_book: true, lead_stage: 'Ready to Book', take_away: takeAway ? 'Yes (+$5/visit)' : 'No',
          start_date: canPickDate ? date : '', additional_notes: notes.trim(), company_website: '',
          source: webLead.source || 'scoopyavl.com/quote', submitted_at: new Date().toISOString(),
          page_url: typeof window !== 'undefined' ? window.location.href : '',
          event_id: webLead.event_id || '', event_name: 'Lead', fbp: webLead.fbp || '', fbc: webLead.fbc || '',
        };
        fetch(QUOTE_WEBHOOK_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ready) }).catch(() => {});
        try { sessionStorage.removeItem('scoopy_avl_web_lead'); } catch { /* ignore */ }
      }
      setDone({ date: canPickDate ? date : '' });
      if (!isTest && typeof window !== 'undefined') {
        window.dataLayer = window.dataLayer || [];
        window.dataLayer.push({ event: 'booking_complete', plan, value: price, currency: 'USD' });
        if (window.fbq && !isWeb) window.fbq('track', 'Schedule', { content_name: 'Online Booking', value: price, currency: 'USD' });
      }
    } catch {
      setSendError(`That didn't go through. Please try again, or call or text us at ${PHONE}.`);
    } finally {
      setSending(false);
    }
  };

  if (done) {
    return (
      <Shell>
        <div className="text-center">
          <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-6">
            <CheckCircle2 className="w-10 h-10 text-primary" />
          </div>
          <h1 className="text-3xl font-bold mb-3">{done.date ? 'You’re booked!' : 'Got it!'}</h1>
          {done.date ? (
            <p className="text-lg mb-2">Your first visit is <strong>{prettyDate(done.date)}</strong>.</p>
          ) : (
            <p className="text-lg mb-2">We&rsquo;ll text you your start day shortly.</p>
          )}
          {everyLine && <p className="text-muted-foreground mb-2">{everyLine}</p>}
          <div className="mx-auto my-6 max-w-md rounded-2xl border border-border/60 p-5 text-left">
            <p className="mb-3 font-semibold">What happens next</p>
            <ul className="space-y-3 text-sm">
              <li>We&rsquo;ll text you your first invoice{freeFirst ? ' (your first visit is free)' : ''}.</li>
              <li>You&rsquo;ll get a reminder before your visit and a photo of your closed gate when we&rsquo;re done.</li>
            </ul>
          </div>
          <a href={`sms:${PHONE_TEL}`} className="underline">Questions? Call or text {PHONE}</a>
        </div>
      </Shell>
    );
  }

  if (loadError) {
    return (
      <Shell>
        <h1 className="text-2xl font-bold mb-3">Let&rsquo;s get you on the schedule</h1>
        <p className="mb-6 text-muted-foreground">We couldn&rsquo;t open your booking link. Text us and we&rsquo;ll set up your start day, or get a fresh price below.</p>
        <div className="flex flex-col gap-3">
          <Button asChild size="lg" className="h-12"><a href={`sms:${PHONE_TEL}`}>Call or text {PHONE}</a></Button>
          <Button asChild size="lg" variant="outline" className="h-12"><Link to="/quote">Get my price</Link></Button>
        </div>
      </Shell>
    );
  }

  if (!lead) {
    return (
      <Shell>
        <div className="flex items-center justify-center gap-3 py-10 text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" /> Loading your plan...
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <h1 className="text-2xl md:text-3xl font-bold mb-2">{lead.first_name ? `Hi ${lead.first_name}, pick your start date` : 'Pick your start date'}</h1>
      <p className="text-muted-foreground mb-2">
        {planText(lead)}{price ? <> &middot; <strong className="text-foreground">${price}</strong>{plan === 'onetime' ? '' : ' per visit'}</> : null}
      </p>
      {freeFirst && <p className="mb-6 text-sm font-semibold text-primary">Your first visit is free.</p>}
      {!freeFirst && <div className="mb-6" />}

      <label className="block text-sm font-medium mb-1" htmlFor="book-street">Street address</label>
      <div className="relative mb-3" ref={streetBoxRef}>
        <Input
          id="book-street"
          autoComplete="off"
          placeholder="Start typing your address"
          value={street}
          onChange={e => { setStreet(e.target.value); setCity(''); }}
          onFocus={() => { if (suggestions.length) setShowSuggestions(true); }}
          className="h-12"
        />
        {showSuggestions && suggestions.length > 0 && (
          <div className="absolute z-20 mt-1 w-full overflow-hidden rounded-xl border border-border bg-background shadow-lg">
            {suggestions.map(s => (
              <button
                key={s.placeId}
                type="button"
                onClick={() => pickSuggestion(s)}
                className="flex w-full flex-col items-start px-4 py-3 text-left hover:bg-muted"
              >
                <span className="text-base">{s.mainText}</span>
                {s.secondaryText && <span className="text-sm text-muted-foreground">{s.secondaryText}</span>}
              </button>
            ))}
          </div>
        )}
      </div>

      <label className="block text-sm font-medium mb-1" htmlFor="book-zip">ZIP code</label>
      <Input id="book-zip" inputMode="numeric" maxLength={5} value={zip} onChange={e => setZip(e.target.value.replace(/\D/g, '').slice(0, 5))} className="h-12 mb-5 w-32" />

      {canPickDate ? (
        <>
          <p className="text-sm font-medium mb-2 flex items-center gap-2"><CalendarDays className="h-4 w-4" />
            {plan === 'twiceweekly' ? 'We come Tuesdays and Fridays. Pick your first visit:' : 'Pick your first visit. You’ll stay on that day each time we come:'}
          </p>
          {groups.map(g => (
            <div key={g.code} className="mb-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{DAY_NAME[g.code]}s</p>
              <div className="grid gap-2">
                {g.dates.map(d => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setDate(d)}
                    className={`h-12 rounded-xl border text-base font-semibold transition-colors ${date === d ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-background hover:border-primary'}`}
                  >
                    {prettyDate(d)}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="mb-1" />
        </>
      ) : (
        /^\d{5}$/.test(zip) && <p className="mb-5 rounded-xl bg-muted p-4 text-sm">We&rsquo;ll text you about {zip} to see if it&rsquo;s on our route.</p>
      )}

      {!!plan && (
        <label className="mb-5 flex items-start gap-3 rounded-xl border border-border p-4 cursor-pointer">
          <input type="checkbox" checked={takeAway} onChange={e => setTakeAway(e.target.checked)} className="mt-1 h-5 w-5 accent-primary" />
          <span><span className="font-medium">Haul the waste away</span> <span className="text-muted-foreground">(+$5{recurring ? ' per visit' : ''})</span><br /><span className="text-sm text-muted-foreground">Otherwise we bag it and leave it in your trash can.</span></span>
        </label>
      )}

      <label className="block text-sm font-medium mb-1" htmlFor="book-notes">Anything that helps us do a better job? (optional)</label>
      <p className="text-sm text-muted-foreground mb-2">Gate location and code, areas to focus on, dogs that need to stay inside.</p>
      <textarea
        id="book-notes"
        rows={4}
        placeholder="Side gate on the left, code 1234. Most of the mess is by the back fence."
        value={notes}
        onChange={e => setNotes(e.target.value)}
        className="mb-5 flex w-full rounded-md border border-input bg-background px-3 py-2 text-base placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />

      <div className="mb-5 rounded-xl border border-border p-4">
        <p className="font-medium mb-1">Where we&rsquo;ll reach you</p>
        <p className="text-sm text-muted-foreground mb-3">Please double-check these. Your first invoice and visit reminders come by text.</p>
        <label className="block text-sm font-medium mb-1" htmlFor="book-phone">Mobile number</label>
        <Input id="book-phone" type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} className="h-12 mb-1" />
        {phone && !phoneOk && <p className="mb-2 text-sm text-destructive">Please enter a 10-digit mobile number.</p>}
        <label className="block text-sm font-medium mb-1 mt-2" htmlFor="book-email">Email</label>
        <Input id="book-email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" value={email} onChange={e => setEmail(e.target.value)} className="h-12" />
        {email && !emailOk && <p className="mt-1 text-sm text-destructive">That email doesn&rsquo;t look right. Please check it.</p>}
      </div>

      {sendError && <p className="mb-3 text-sm text-destructive">{sendError}</p>}
      <Button onClick={book} disabled={!ready || sending} className="w-full h-12 text-base">
        {sending ? 'Booking...' : canPickDate ? 'Book my first visit' : 'Send my details'}
      </Button>
      <p className="mt-3 text-xs text-muted-foreground text-center">
        By booking you agree to our <Link to="/terms-of-service" className="underline">service terms</Link>.
      </p>
    </Shell>
  );
};

export default BookPage;
