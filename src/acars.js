// ---------------- ACARS decoding: plain-English type + key fields ----------------
const ACARS_KIND = {
  pos: { t: 'Aircraft location update', d: 'An automatic message with the aircraft’s location, height, and sometimes fuel or arrival time.', ic: 'pin', c: '#64d2ff' },
  oooi: { t: 'Departure or arrival time', d: 'Automatic times for leaving the gate, taking off, landing, and reaching the gate.', ic: 'clock', c: '#ffd60a' },
  eta: { t: 'Arrival time update', d: 'A new estimate of when the aircraft will arrive.', ic: 'clock', c: '#ffd60a' },
  wx: { t: 'Weather report', d: 'Airport or in-flight weather sent to or requested by the crew.', ic: 'cloud', c: '#a2c4ff' },
  atis: { t: 'Airport information (ATIS)', d: 'An automatic airport update with weather, active runways, and notices.', ic: 'tower', c: '#bf5af2' },
  cpdlc: { t: 'Message with air traffic control', d: 'Pilots and controllers exchange instructions and requests by text.', ic: 'tower', c: '#bf5af2' },
  adsc: { t: 'Oceanic location report', d: 'An automatic location and route update sent to air traffic control over the ocean.', ic: 'pin', c: '#64d2ff' },
  media: { t: 'Aircraft radio status', d: 'Shows whether the aircraft connected to or lost a radio link, such as ground radio or satellite.', ic: 'wave', c: '#8e8e93' },
  ping: { t: 'Automatic connection check', d: 'A brief automatic message that checks the radio connection. It contains no conversation.', ic: 'wave', c: '#8e8e93' },
  maint: { t: 'Aircraft health report', d: 'Automatic engine or equipment information sent to the airline’s maintenance team.', ic: 'gear', c: '#ff9f0a' },
  ops: { t: 'Airline operations update', d: 'An automatic update for airline staff, such as fuel, baggage, or crew information.', ic: 'doc', c: '#30d158' },
  text: { t: 'Crew or airline message', d: 'A written message between the crew and airline staff.', ic: 'chat', c: '#30d158' },
  status: { t: 'Flight update', d: 'An update about departure, delay, or flight-plan status.', ic: 'doc', c: '#30d158' },
  other: { t: 'Airline data message', d: 'An airline-specific message. Some private airline codes cannot be translated.', ic: 'doc', c: '#8e8e93' },
};
const ACARS_ICONS = {
  pin: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3" fill="currentColor" stroke="none"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  cloud: '<path d="M7 18h10a4 4 0 0 0 .4-8A6 6 0 0 0 6 11a3.5 3.5 0 0 0 1 7z"/>',
  tower: '<path d="M9 21l1.5-10h3L15 21M8 8h8l-1 3H9zM12 3v5M10 5h4"/>',
  wave: '<path d="M4 12c2-4 4-4 6 0s4 4 6 0 3-3 4-2"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  doc: '<path d="M7 3h7l4 4v14H7z"/><path d="M14 3v4h4M9.5 12h6M9.5 15.5h6"/>',
  chat: '<path d="M4 5h16v11H9l-5 4z"/>',
};
function acIcon(k) { return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ACARS_ICONS[k] || ACARS_ICONS.doc}</svg>`; }
function hhmm(s) { if (!s || s.length < 4) return null; const h = +s.slice(0, 2), m = +s.slice(2, 4); return h < 24 && m < 60 ? `${s.slice(0, 2)}:${s.slice(2, 4)}Z` : null; }
function readable(t) { if (!t) return false; const w = t.match(/[A-Za-z]{3,}/g) || []; const words = w.filter((x) => /[AEIOUaeiou]/.test(x)); return words.length >= 3 && words.join('').length / t.replace(/\s/g, '').length > 0.45; }
// strip Type-B / ground-system routing headers (".HDQASSN 130810 AGM AN OO-SNL/FI SN2730/MA 075I - ", "QUARINCXA~1")
function stripHdr(raw) { return raw.replace(/^\s*\/C\d\s+DISPATCH MSG\s*\/\s*/i, '').replace(/^\s*QU[A-Z]{5,8}\d{6}[A-Z]{0,3}\s+/, '').replace(/^\s*[A-Z0-9]{4}\s+(DSPTCH|DISPATCH|MSG|FREETEXT)\s+\S+\s+[A-Z]{4}\/[A-Z]{4}\s+\.?[A-Z0-9-]+\s*/, '').replace(/^\s*\.?[A-Z0-9]{7}\s+\d{6}\s+[A-Z]{2,4}\s+AN\s+[A-Z0-9-]+(\/[A-Z]{2}\s+[A-Z0-9]+)*\s*-\s*/, '').replace(/^\s*QU[A-Z0-9]{5,8}~\d/, '').replace(/^\s*-\s*/, '').trim(); }
// human free text: readable words, not a document/form/auto-report
const MACHINE_TXT = /DANGEROUS GOODS|SIGNED BY|DISPATCH RELEASE|CAN BE MADE WITH SAFETY|CREW LIST|(\bU\d{6}\b.*){2}|PAX AND BAG|WEIGHT AND BALANCE|\bPDC\b|PRE-?DEPARTURE CLEARANCE|\bNOTOC\b|HAZMAT|LOAD ?SHEET|LOADSHEET|TRIM SHEET|LANDING DATA|TAKEOFF DATA|T\/O DATA|PERF DATA|DIAGNOSTIC|\bLRU\b|FLIGHT PLAN .{0,40}AVAILABLE|IS AVAILABLE FOR|ACMF|SNAPSHOT REPORT|REPORT GENERATED|DO NOT REPLY|AUTO(MATED|MATIC)? (MSG|MESSAGE)|MAIL RESULT|EMAIL MESSAGE SENT|NO PARTICIPATING ATIS|\bMETAR\b|\bTAF\b|_{4,}|\*{6,}|PART \d+ OF \d+/;
function isHumanText(t) { if (!t || t.length > 520) return false; const U = t.toUpperCase(); if (MACHINE_TXT.test(U)) return false; return readable(t) && wordy(t); }
function decodeAcars(m) {
  const L = (m.label || '').trim(); const raw = String(m.text || m.data || '').trim(); const T = raw.toUpperCase(); const txt = stripHdr(raw); const human = isHumanText(txt);
  let kind = 'other'; const f = []; let body = '';
  // position from structured fields or text
  let lat = m.latitude, lon = m.longitude;
  if (lat == null) {
    const p = T.match(/([NS])\s?(\d{2})(\d{2})\.?(\d)?\s*,?\s*([EW])\s?(\d{3})(\d{2})\.?(\d)?/) || T.match(/([NS])\s?(\d{2})\.(\d{2,3})\s*,?\s*([EW])\s?(\d{2,3})\.(\d{2,3})/);
    if (p && p.length >= 8) { lat = (+p[2] + (+p[3] + (+p[4] || 0) / 10) / 60) * (p[1] === 'S' ? -1 : 1); lon = (+p[6] + (+p[7] + (+p[8] || 0) / 10) / 60) * (p[5] === 'W' ? -1 : 1); }
    else if (p) { lat = parseFloat(p[2] + '.' + p[3]) * (p[1] === 'S' ? -1 : 1); lon = parseFloat(p[5] + '.' + p[6]) * (p[4] === 'W' ? -1 : 1); }
    if (lat != null && (Math.abs(lat) > 90 || Math.abs(lon) > 180 || isNaN(lat))) lat = lon = null;
  }
  const fl = T.match(/\bFL\s?(\d{3})\b/); const alt = m.altitude || (fl ? +fl[1] * 100 : null);
  const eta = T.match(/\bETA\s?(\d{4})\b/); const fob = T.match(/\bFOB\s?(\d{3,6})\b/); const sat = T.match(/\b(?:SAT|OAT)\s?([MP+-]?\d{1,2})\b/);
  const aps0 = [m.departingAirport, m.destinationAirport].filter((x) => x && /^[A-Z]{4}$/.test(x));
  const aps = aps0.length === 2 ? aps0 : (T.match(/\b[A-Z]{4}\b/g) || []).filter((c) => AIRPORTS.some((a) => a[0] === c));
  // classify
  if (L === '_d' || L === 'Q0' || (!raw && /^(_D|SQ)$/i.test(L))) kind = 'ping';
  else if (L === 'SA' || L === 'MA') {
    kind = 'media'; const s = T.match(/^\d?([EL])([VSHG2X])(\d{6})/);
    if (s) { f.push(['Link', ({ V: 'VHF', S: 'Satellite', H: 'HF', G: 'Satellite (GEO)', '2': 'VDL Mode 2', X: 'Iridium' })[s[2]] || s[2]], ['Status', s[1] === 'E' ? 'Established' : 'Lost'], ['At', hhmm(s[3]) || s[3]]); }
  } else if (/^(1[0-3]|Q[A-FPRS])$/.test(L) || /\b(OUT|OFF|ON|IN)\s?\d{4}\b/.test(T)) {
    kind = 'oooi'; const nm = { '10': 'Out', '11': 'Off', '12': 'On', '13': 'In', QA: 'Out', QB: 'Off', QC: 'On', QD: 'In', QP: 'Out', QR: 'On', QS: 'In' }[L];
    const times = T.match(/\b\d{4}\b/g) || []; if (nm) f.push(['Event', nm]); if (times[0] && hhmm(times[0])) f.push(['Time', hhmm(times[0])]);
  } else if (L === 'A9' || L === 'B9' || /\bATIS\b|\bINFO(RMATION)? [A-Z]\b/.test(T)) {
    kind = 'atis'; const inf = T.match(/\bINFO(?:RMATION)?\s([A-Z])\b/); if (inf) f.push(['Information', inf[1]]); const rw = T.match(/\b(?:RWY|RUNWAY)S?\s?(\d{2}[LRC]?)/); if (rw) f.push(['Runway', rw[1]]);
  } else if (L === 'AA' || L === 'BA' || L === 'A0' || /\b(CPDLC|WILCO|UNABLE|CLIMB TO|DESCEND TO|MAINTAIN FL|CONTACT [A-Z]+ \d{3}\.\d)/.test(T)) {
    kind = 'cpdlc'; const cl = T.match(/(CLIMB TO [A-Z0-9 ]{3,20}|DESCEND TO [A-Z0-9 ]{3,20}|MAINTAIN [A-Z0-9 ]{3,16}|CONTACT [A-Z ]+\d{3}\.\d{1,3}|PROCEED DIRECT TO [A-Z0-9]+|WILCO|UNABLE|ROGER)/); if (cl) f.push(['Clearance', cl[1].trim()]);
  } else if (L === 'B6' || L === 'A6') kind = 'adsc';
  else if (/METAR|TAF|\bWX\b|\/WXR|PWI|WIND/.test(T) || L === '5U' || L === '5D') {
    kind = 'wx'; const me = T.match(/\b(METAR|TAF)\s+([A-Z]{4})/); if (me) f.push([me[1], me[2]]);
  } else if (/^#?(DFB|CFB|MCB|M1BCFB)|\bENG\b.*\bEGT\b|FAULT|\bCMC\b/.test(T) || /^(H1)$/.test(L) && /^#(DF|CF)/.test(T)) kind = 'maint';
  else if (lat != null || /\bPOS(N|S|ITION)?\b|#M1BPOS|\bPOSRPT\b|\/POS[A-Z]{0,4}\b/.test(T) || ['80', '83', '21', '22', '44', '16', '15'].includes(L) && lat != null) kind = 'pos';
  else if (L === '14' || L === '8E' || eta) kind = 'eta';
  else if (['15', '20', '5Z', '4N', '37', '2Z', '7A', 'RA', 'C1'].includes(L)) kind = human ? 'text' : (L === '15' || L === '20' ? 'status' : 'ops');
  else if (human) kind = 'text';
  else if (raw) kind = 'ops';
  if (lat != null) f.push(['Position', `${Math.abs(lat).toFixed(2)}°${lat >= 0 ? 'N' : 'S'} ${Math.abs(lon).toFixed(2)}°${lon >= 0 ? 'E' : 'W'}`]);
  if (alt) f.push(['Altitude', fmtInt(alt) + ' feet']);
  if (eta && hhmm(eta[1])) f.push(['ETA', hhmm(eta[1])]);
  if (fob) f.push(['Fuel on board', fmtInt(+fob[1]) + ' (unit not provided)']);
  if (sat) f.push(['Outside air', sat[1].replace(/^M/, '−').replace(/^P/, '+') + ' °C']);
  if (aps.length >= 2 && kind !== 'atis') f.push(['Route', aps[0] + ' → ' + aps[aps.length - 1]]); else if (aps.length === 1) f.push([kind === 'atis' ? 'Airport' : 'Airport', aps[0]]);
  if (kind === 'text' || kind === 'cpdlc' || kind === 'wx') body = '';
  return { kind, k: ACARS_KIND[kind], fields: f.slice(0, 5), body, raw, txt, label: L };
}
// ---------------- one-line plain-English headline, derived only from the message itself ----------------
function apCity(icao) { const a = AIRPORTS.find((x) => x[0] === icao); return a ? a[3] : icao; }
function kfmt(n) { return n >= 1000 ? (n / 1000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '') + 'k' : String(n); }
const ACARS_PHRASES = [
  [/\b(MEDICAL|MEDLINK|MEDAIRE|DOCTOR|PARAMEDIC|UNCONSCIOUS|CHEST PAIN|ILL PAX|SICK PAX)\b/, 'Medical issue on board'],
  [/\bDIVERT(ING|ED)?\b/, 'Talking about a diversion'],
  [/\b(LAV|LAVS|LAVATORY|TOILET)\b.*\b(INOP|CLOG|BROKEN|LEAK|OVERFLOW)/, 'Lavatory out of order'],
  [/\b(LAV|LAVATORY|TOILET)\b/, 'Note about a lavatory'],
  [/\b(WCHR|WHEELCHAIR|WCHC|WCHS)\b/, 'Wheelchair needed on arrival'],
  [/\b(UNRULY|DISRUPTIVE|INTOX|DRUNK)\b/, 'Disruptive passenger reported'],
  [/\bTURB(ULENCE)?\b/, 'Turbulence report'],
  [/\b(BIRD ?STRIKE)\b/, 'Bird strike reported'],
  [/\b(INOP|DEFECT|MEL|WRITE ?UP|BROKEN|FAILED|FAULT)\b/, 'Crew reports a broken item'],
  [/\b(CATERING|MEALS?|COFFEE|ICE)\b/, 'Catering note'],
  [/\b(CONNECTIONS?|CNX|MISCONNECT)\b/, 'Passenger connections update'],
  [/\bGATE\s+([A-Z]?\d{1,3}[A-Z]?)\b/, (m) => `Gate ${m[1]} assigned`],
  [/\b(DELAY(ED)?|LATE)\b/, 'Delay update'],
  [/\b(CREW|DUTY|LEGALITY|REST)\b.*\b(TIME|LIMIT|SCHED|DUTY)\b/, 'Crew duty-time note'],
  [/\b(BAGS?|BAGGAGE|CARGO|HOLD|ULD)\b/, 'Baggage / cargo note'],
  [/\b(PAX|PASSENGERS?)\b.*\b(COUNT|TOTAL|BOARDED)\b|\bPAX\s?\d+/, 'Passenger count'],
  [/\bRWY\s?(\d{2}[LRC]?)\b/, (m) => `Runway ${m[1]} mentioned`],
];
function quoteOf(raw) {
  const s = raw.replace(/[\r\n]+/g, ' ').replace(/\s+/g, ' ').replace(/^[^A-Za-z]+/, '').trim();
  const words = s.split(' ').filter(Boolean).slice(0, 7).join(' ');
  const q = words.length > 46 ? words.slice(0, 44).replace(/\s\S*$/, '') : words;
  return q ? q.charAt(0).toUpperCase() + q.slice(1).toLowerCase() + (s.length > q.length ? '…' : '') : '';
}
const ABBR = { PAX: 'pax', PLS: 'please', PLZ: 'please', ACFT: 'aircraft', AC: 'aircraft', WX: 'weather', RQST: 'request', REQ: 'request', MX: 'maintenance', MAINT: 'maintenance', INOP: 'broken', ARR: 'arrival', DEP: 'departure', ETA: 'ETA', FA: 'FA', CAPT: 'captain', FO: 'F/O', FLT: 'flight', APPROX: 'about', TKS: 'thanks', THX: 'thanks', U: 'you', UR: 'your', W: 'with', WO: 'without', RTE: 'route', CNX: 'connections', BTW: 'by the way', NEG: 'no', AFFIRM: 'yes', ASAP: 'ASAP', ATC: 'ATC', LAV: 'lav', GND: 'ground', OPS: 'ops', DISP: 'dispatch' };
const FILLER = /\b(PLEASE ADVISE|PLS ADVISE|PLS ADV|ADVISE|GOOD (MORNING|AFTERNOON|EVENING)|HELLO|HI|THANKS?|THX|TKS|REGARDS|CAPT?\s+[A-Z]+)\b/g;
function gist(raw) {
  const T = raw.toUpperCase().replace(/[\r\n]+/g, ' ').replace(/[^A-Z0-9 ,.'\/?-]/g, ' ').replace(FILLER, ' ').replace(/\s+/g, ' ').replace(/^[\s,.-]+|[\s,.-]+$/g, '');
  if (!T) return '';
  const w = T.split(' ').map((x0) => { const x = x0.replace(/[,.?]+$/, ''); const p = x0.slice(x.length); return (ABBR[x] || (/^[A-Z]{3,4}$/.test(x) && AIRPORTS.some((a) => a[0] === x || a[1] === x) ? x : /\d/.test(x) ? x : x.toLowerCase())) + p; });
  return { n: w.length, s: w.join(' ').replace(/^./, (c) => c.toUpperCase()) };
}
function wordy(raw) { const tk = raw.split(/\s+/).filter(Boolean); if (tk.length < 2) return false; const w = tk.filter((x) => /^[A-Za-z']{2,}[,.?!]?$/.test(x) && /[AEIOUYaeiouy]/.test(x) && !/[^AEIOUYaeiouy\W]{4,}/.test(x)); return w.length / tk.length >= 0.6; }
function acarsHeadline(d0, m) {
  const d = { ...d0, raw: d0.txt != null ? d0.txt : d0.raw }; const T = d.raw.toUpperCase(); const F = Object.fromEntries(d.fields);
  const dest = m.destinationAirport && /^[A-Z]{4}$/.test(m.destinationAirport) ? m.destinationAirport : null;
  const ap1 = (F.Airport || (F.Route || '').split(' → ').pop() || dest || '').trim();
  const fob = T.match(/\bFOB\s?(\d{3,6})\b/);
  const R = d.raw.trim();
  if (d.kind === 'media') return !F.Status ? 'Automatic radio connection update' : F.Status === 'Lost' ? 'Aircraft lost its connection on ' + radioLink(F.Link) : 'Aircraft connected using ' + radioLink(F.Link);
  if (d.kind === 'cpdlc' && R) return acarsCpdlcPlain(d, m).replace(/\.$/, '');
  if (d.kind !== 'ping' && !R) return 'Empty datalink frame';
  if (/^RESREQ\b/.test(T)) return 'Asking the ground to resend a message';
  if (d.label === 'SQ') { const g = T.match(/^0\dX[AS]([A-Z]{3})([A-Z]{4})/); const a = g && AIRPORTS.find((x) => x[1] === g[1] || x[0] === g[2]); return `Ground radio station check-in${a ? ' · ' + a[3] : g ? ' · ' + g[1] : ''}`; }
  if (/^[0-9A-F]{24,}$/.test(T.replace(/\s/g, ''))) return 'Automatic coded message (contents unavailable)';
  if (d.kind === 'media' && !F.Status) return 'Automatic radio connection update';
  if (/\.CR1\./.test(T)) return 'Connecting to air traffic control'; if (/\.CC1\./.test(T)) return 'Connected to air traffic control'; if (/\.DR1\./.test(T)) return 'Disconnected from air traffic control';
  if (d.kind !== 'pos' && !readable(R) && (R.replace(/[^0-9]/g, '').length / Math.max(1, R.replace(/\s/g, '').length)) > 0.55) return 'Numeric airline data (coded)';
  switch (d.kind) {
    case 'ping': return 'Radio check-in, nothing said';
    case 'media': return F.Status ? `${F.Status === 'Lost' ? 'Lost' : 'Switched to'} ${F.Link || 'datalink'} ${F.Status === 'Lost' ? 'link' : 'link'}` : 'Datalink status update';
    case 'oooi': {
      const at = F.Time ? ` at ${F.Time}` : '';
      if (F.Event === 'Out') return `Pushed back from the gate${at}`;
      if (F.Event === 'Off') return `Took off${at}`;
      if (F.Event === 'On') return `Landed${ap1 ? ' in ' + apCity(ap1) : ''}${at}`;
      if (F.Event === 'In') return `Parked at the gate${ap1 ? ' in ' + apCity(ap1) : ''}${at}`;
      const ev = T.match(/\b(OUT|OFF|ON|IN)\s?(\d{4})\b/); if (ev) return `${{ OUT: 'Pushback', OFF: 'Takeoff', ON: 'Landing', IN: 'Gate arrival' }[ev[1]]} time ${hhmm(ev[2]) || ev[2]}`;
      return 'Gate / runway times update';
    }
    case 'atis': return `${ap1 ? apCity(ap1) + ' ' : ''}airport info${F.Information ? ' “' + F.Information + '”' : ''}${F.Runway ? ` · runway ${F.Runway}` : ''}`;
    case 'cpdlc': {
      const c = F.Clearance || '';
      if (/^WILCO/.test(c)) return 'Crew accepts ATC instruction'; if (/^UNABLE/.test(c)) return 'Crew can’t comply with ATC request'; if (/^ROGER/.test(c)) return 'Crew acknowledges ATC';
      if (c) return 'ATC: ' + c.toLowerCase().replace(/\bfl(\d{3})/, 'FL$1').replace(/^./, (x) => x.toUpperCase());
      return /\bREQ/.test(T) ? 'Crew request to ATC' : 'Datalink exchange with ATC';
    }
    case 'adsc': return 'Automatic position report to oceanic ATC';
    case 'wx': {
      const me = T.match(/\b(METAR|TAF)\s+([A-Z]{4})/); const city = me ? apCity(me[2]) : ap1 ? apCity(ap1) : '';
      if (/\bREQ|REQUEST/.test(T) && !me) return `Asking for ${city ? city + ' ' : ''}weather`;
      if (me) return `${city} ${me[1] === 'TAF' ? 'forecast' : 'weather report'}`;
      if (/WIND/.test(T)) return 'Winds aloft update'; return city ? `${city} weather` : 'Weather update';
    }
    case 'maint': return /FAULT|CMC/.test(T) ? 'Fault data sent to maintenance' : /EGT|ENG/.test(T) ? 'Engine health snapshot' : 'Maintenance data';
    case 'pos': { const rt = F.Route ? F.Route.split(' → ').map(apCity).join(' → ') : ''; return `Position report${F.Altitude ? ' at ' + F.Altitude : ''}${fob ? ` · fuel ${kfmt(+fob[1])}` : ''}${rt ? ' · ' + rt : ''}`; }
    case 'eta': return F.ETA ? `Arriving${ap1 ? ' ' + apCity(ap1) : ''} around ${F.ETA}` : 'Updated arrival estimate';
  }
  if (readable(d.raw) && wordy(d.raw)) {
    const g = gist(d.raw); if (g && g.n >= 2 && g.n <= 9 && g.s.length <= 60) return g.s;
    for (const [re, h] of ACARS_PHRASES) { const mm = T.match(re); if (mm) return typeof h === 'function' ? h(mm) : h; }
    if (fob) return `Fuel update: ${kfmt(+fob[1])}`;
    const g2 = gist(d.raw); if (g2 && g2.n) { const ws = g2.s.split(' '); let q = ws.slice(0, 7).join(' '); if (q.length > 46) q = q.slice(0, 44).replace(/\s\S*$/, ''); return `Crew note: “${q.replace(/[,.]$/, '')}${ws.length > 7 ? '…' : ''}”`; }
  }
  if (fob) return `Fuel update: ${kfmt(+fob[1])}`;
  if (F.Route) { const [a, b] = F.Route.split(' → '); return `Airline message · ${apCity(a)} → ${apCity(b)}`; }
  if (d.kind === 'status') return 'Flight status (coded)';
  return d.raw ? 'Coded airline data' : 'Empty datalink message';
}
// ---------------- tone (red / yellow / green) + interest ranking, from the real message content only ----------------
const RED_RX = /\b(BOMB|THREAT|HIJACK\w*|TURN(ING|ED)? ?(BACK|AROUND)|TURNBACK|LAW ENFORCEMENT|\bLEO\b|MET BY POLICE|MAYDAY|PAN ?PAN|EMERG(ENCY)?|DIVERT(ING|ED)?|DIVERSION|MEDICAL|MEDLINK|MEDAIRE|STAT ?MD|DOCTOR|PHYSICIAN|ILL (PAX|PASSENGER)|UNWELL|UNCONSCIOUS|CARDIAC|SEIZURE|BLEEDING|DEFIB|SMOKE|FUMES|FIRE|BIRD ?STRIKE|LIGHTNING STRIKE|SEV(ERE)? TURB|MOD(ERATE)? TURB|INJUR(Y|ED)|UNRULY|DISRUPTIVE|RESTRAIN(ED)?|POLICE|SECURITY ISSUE|FAULT|FAIL(ED|URE)?|INOP|DEFECT|LEAK(ING)?|MEL ITEM|\bAOG\b|TECH(NICAL)? (ISSUE|PROBLEM)|GO ?AROUND|REJECTED T\/?O|RETURN(ING)? TO (GATE|STAND|FIELD|BASE)|\bRTB\b|DELAYED|DELAY(S)? (OF |DUE |\d)|\bDLY \d|CANCEL(L?ED)?|LATE ARR)/;
function acarsTone(d, m) {
  const T = (d.raw || '').toUpperCase();
  if (['7500', '7600', '7700'].includes(String(m.squawk || ''))) return 'red';
  if (d.kind === 'maint' && /FAULT|FAIL|WARN|CAUTION|EXCEED|INOP|LEAK/.test(T)) return 'red';
  if (MACHINE_TXT.test(T) && !/MAYDAY|PAN ?PAN|EMERG|DIVERT|MEDICAL|MEDLINK|SMOKE|FIRE\b/.test(T)) return d.kind === 'text' ? 'green' : 'yellow';
  if (!['ping', 'media', 'atis', 'wx', 'pos', 'adsc', 'oooi'].includes(d.kind) && RED_RX.test(T)) {
    // ignore the routine machine phrases that contain those words (e.g. "NO FAULTS", "DELAY CODE 00")
    if (!/\bNO (FAULTS?|DELAY)\b|\bFAULTS?:? ?(NIL|NONE|0)\b|\bDELAY CODE 00\b/.test(T)) return 'red';
  }
  if (d.kind === 'text') return 'green';
  return 'yellow';
}
function acarsHuman(d) { return d.kind === 'text' || (d.kind === 'cpdlc' && wordy(d.raw || '')); }
function acarsCoded(d) { if (['ping', 'media', 'adsc'].includes(d.kind)) return true; if (['ops', 'other', 'maint', 'status', 'eta'].includes(d.kind)) return !readable(d.raw) || !wordy(d.raw); return false; }
function acarsScore(d, m) { const t = acarsTone(d, m); let s = t === 'red' ? 30 : t === 'green' ? 24 + Math.min(12, acarsFun(d) * 4) : 0; if (acarsHuman(d)) s += 8; if (acarsCoded(d)) s -= 20; if (['cpdlc', 'atis', 'wx', 'oooi', 'pos'].includes(d.kind)) s += 4; return s; }
// one-sentence plain-English summary for the card (what kind of message and what it says, nothing invented)
function acarsSummary(d, m, hl) {
  const F = Object.fromEntries(d.fields);
  if (d.kind === 'text' && d.body) return 'Free text from the crew, dispatch or ground staff, shown as sent.';
  if (d.kind === 'pos') return `Automatic position report${F.Altitude ? ' at ' + F.Altitude : ''}${F['Fuel on board'] ? ', fuel ' + F['Fuel on board'] : ''}.`;
  if (d.kind === 'oooi') return `Automatic block-time report${F.Event ? ': ' + F.Event.toLowerCase() + (F.Time ? ' at ' + F.Time : '') : ''}.`;
  return d.k.d.split(/(?<=\.)\s/)[0];
}
// ---------------- plain-English decoder: one readable sentence for every message ----------------
const ABBR2 = { PAX: 'passengers', PSGR: 'passenger', PSGRS: 'passengers', ETA: 'ETA', ETD: 'ETD', WX: 'weather', MX: 'maintenance', MTC: 'maintenance', MAINT: 'maintenance', RTN: 'return', RTRN: 'return', PLS: 'please', PLZ: 'please', PLSE: 'please', ACFT: 'aircraft', 'A/C': 'aircraft', AC: 'aircraft', THX: 'thanks', TKS: 'thanks', THKS: 'thanks', TNX: 'thanks', RGDS: 'regards', BRGDS: 'best regards', REQ: 'request', RQST: 'request', REQST: 'request', ADV: 'advise', ADVS: 'advise', INFO: 'info', INOP: 'inoperative', 'U/S': 'unserviceable', FA: 'flight attendant', FAS: 'flight attendants', CA: 'captain', CAPT: 'captain', FO: 'first officer', 'F/O': 'first officer', DISP: 'dispatch', DSPTCH: 'dispatch', OPS: 'operations', OPNS: 'operations', FLT: 'flight', FLTS: 'flights', ARR: 'arrival', ARVL: 'arrival', DEP: 'departure', DEPT: 'departure', DEST: 'destination', ALTN: 'alternate', APT: 'airport', ARPT: 'airport', RWY: 'runway', TWY: 'taxiway', GTE: 'gate', GT: 'gate', CONN: 'connection', CNX: 'connection', CNXN: 'connection', CONX: 'connections', MINS: 'minutes', MIN: 'minutes', HRS: 'hours', HR: 'hour', APPROX: 'approximately', APX: 'approximately', ABT: 'about', 'W/': 'with', WO: 'without', 'W/O': 'without', BTW: 'by the way', ASAP: 'as soon as possible', NLT: 'no later than', OTP: 'on-time performance', FOB: 'fuel on board', FUEL: 'fuel', LBS: 'lb', KGS: 'kg', WT: 'weight', WGT: 'weight', TOW: 'take-off weight', ZFW: 'zero-fuel weight', TURB: 'turbulence', CHOP: 'light chop', RIDE: 'ride', RPT: 'report', RPTS: 'reports', MOD: 'moderate', SEV: 'severe', LGT: 'light', OCNL: 'occasional', CONT: 'continuous', CB: 'thunderstorm', CBS: 'thunderstorms', TSTM: 'thunderstorm', TS: 'thunderstorms', ICG: 'icing', DLY: 'delay', DLYD: 'delayed', DLA: 'delay', CXL: 'cancel', CNL: 'cancel', CXLD: 'cancelled', ACK: 'acknowledged', AFF: 'affirmative', NEG: 'negative', ROGER: 'roger', WILCO: 'will comply', UNA: 'unable', STBY: 'stand by', ATC: 'ATC', ATIS: 'ATIS', CLR: 'clearance', CLNC: 'clearance', CLRD: 'cleared', SQK: 'squawk', XPDR: 'transponder', FREQ: 'frequency', ENG: 'engine', ENGS: 'engines', APU: 'APU', HYD: 'hydraulic', ELEC: 'electrical', LDG: 'landing', TO: 'to', TKOF: 'take-off', TOGA: 'go-around power', GA: 'go-around', WC: 'wheelchair', WCHR: 'wheelchair', UMNR: 'unaccompanied minor', UM: 'unaccompanied minor', MAAS: 'meet & assist', LAV: 'lavatory', LAVS: 'lavatories', GALLEY: 'galley', CATER: 'catering', CTRING: 'catering', BEV: 'beverages', BEVS: 'beverages', BKFST: 'breakfast', CREW: 'crew', CRW: 'crew', SKED: 'schedule', SCHED: 'schedule', ENRT: 'en route', ENR: 'en route', POSS: 'possible', PROB: 'probably', ACCT: 'account', NBR: 'number', NR: 'number', NO: 'no', TMRW: 'tomorrow', TDY: 'today', TNGT: 'tonight', YDAY: 'yesterday', AGN: 'again', ANY1: 'anyone', SMTHG: 'something', U: 'you', UR: 'your', R: 'are', B4: 'before', GD: 'good', NITE: 'night', LOL: 'lol' };
Object.assign(ABBR2, { ETA: 'expected arrival time', ETD: 'expected departure time', INOP: 'out of service', 'U/S': 'out of service', ROGER: 'message received', ATC: 'air traffic control', ATIS: 'airport information', SQK: 'radar code', WILCO: 'will follow the instruction', STBY: 'wait' });
function expandText(t) {
  t = String(t || '').replace(/\bFL\s*(\d{3})\b/gi, (_, n) => (Number(n) * 100).toLocaleString('en-US') + ' feet');
  return t.replace(/\s+/g, ' ').trim().split(' ').map((w0) => { const m = w0.match(/^([^A-Za-z0-9\/]*)([A-Za-z0-9\/]+?)([.,!?:;)]*)$/); if (!m) return w0.toLowerCase(); const [, a, w, z] = m; const U = w.toUpperCase();
    if (ABBR2[U] != null) return a + ABBR2[U] + z;
    if (/^[A-Z]{4}$/.test(U) && AIRPORTS.some((x) => x[0] === U)) return a + apCity(U) + z;
    if (/^[A-Z]{3}$/.test(U) && AIRPORTS.some((x) => x[1] === U)) return a + U + z;
    if (/\d/.test(w)) return a + U + z; return a + w.toLowerCase() + z; }).join(' ').replace(/(^|[.!?]\s+)([a-z])/g, (s, p, c) => p + c.toUpperCase());
}
function zLocal(hhmm, ts) { if (!hhmm || !/^\d{4}$/.test(hhmm)) return null; const h = +hhmm.slice(0, 2), mi = +hhmm.slice(2); if (h > 23 || mi > 59) return null; const ref = ts ? new Date(ts) : new Date(); const d = new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), ref.getUTCDate(), h, mi)); if (d - ref > 12 * 3600e3) d.setUTCDate(d.getUTCDate() - 1); if (ref - d > 12 * 3600e3) d.setUTCDate(d.getUTCDate() + 1); return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); }
function whoOf(m) {
  const fn = String(m.flightNumber || m._flight || '').replace(/\s/g, ''); const t = m.tail || (m.airframe && m.airframe.tail) || '';
  const a = fn.match(/^([A-Z0-9]{2})(\d+)[A-Z]?$/), b = fn.match(/^([A-Z]{3})(\d+)[A-Z]?$/);
  const code = b ? b[1] : a && IATA2ICAO[a[1]]; const num = (b || a || [])[2];
  if (code && LIVERIES[code] && num) return LIVERIES[code].n.replace(/ (Air ?Lines|Airlines|Airways|Air Lines)$/i, '') + ' ' + (+num);
  return fn || t || 'this aircraft';
}
function plainAltitude(value) {
  const s = String(value || '').trim(); const m = s.match(/^(FL\s*)?(\d{3}|\d{4,5})$/i); if (!m) return s;
  const n = Number(m[2]); const feet = m[1] || m[2].length === 3 ? n * 100 : n; return feet.toLocaleString('en-US') + ' feet';
}
function plainInstruction(value) {
  const s = String(value || '').toUpperCase(); const c = s.match(/\b(CLIMB TO|DESCEND TO|MAINTAIN)\s+(FL\s?\d{3}|\d{3,5})/);
  if (c) return ({ 'CLIMB TO': 'go up to', 'DESCEND TO': 'go down to', MAINTAIN: 'stay at' })[c[1]] + ' ' + plainAltitude(c[2]);
  const ct = s.match(/CONTACT ([A-Z ]+?)\s(\d{3}\.\d{1,3})/); if (ct) return 'switch to air traffic control radio frequency ' + ct[2] + ' MHz';
  const dr = s.match(/PROCEED DIRECT TO ([A-Z0-9]+)/); if (dr) return 'fly directly to waypoint ' + dr[1];
  if (/^WILCO/.test(s)) return 'the crew will follow the instruction';
  if (/^UNABLE/.test(s)) return 'the crew cannot follow the instruction';
  if (/^ROGER/.test(s)) return 'the crew received the message';
  return s.toLowerCase();
}
function acarsCpdlcPlain(d, m) {
  const T = String(d.txt || d.raw || '').toUpperCase(); const who = whoOf(m);
  const c = T.match(/\b(CLIMB TO|DESCEND TO|MAINTAIN)\s+(FL\s?\d{3}|\d{3,5})/);
  if (c) return 'Air traffic control told ' + who + ' to ' + plainInstruction(c[0]) + '.';
  const ct = T.match(/CONTACT ([A-Z ]+?)\s(\d{3}\.\d{1,3})/);
  if (ct) return 'Air traffic control told ' + who + ' to ' + plainInstruction(ct[0]) + '.';
  const dr = T.match(/PROCEED DIRECT TO ([A-Z0-9]+)/);
  if (dr) return 'Air traffic control cleared ' + who + ' to ' + plainInstruction(dr[0]) + '.';
  if (/\bWILCO\b/.test(T)) return 'The crew told air traffic control they will follow the instruction.';
  if (/\bUNABLE\b/.test(T)) return 'The crew told air traffic control they cannot follow the instruction.';
  if (/\bROGER\b/.test(T)) return 'The crew confirmed they received the message.';
  if (/\bREQ|REQUEST\b/.test(T)) return 'The crew sent a request to air traffic control.';
  return 'Text message between ' + who + ' and air traffic control: ' + expandText(d.txt || d.raw).slice(0, 160);
}
const ATA = { 21: 'air conditioning/pressurisation', 22: 'autoflight', 23: 'communications', 24: 'electrical power', 25: 'cabin equipment', 26: 'fire protection', 27: 'flight controls', 28: 'fuel system', 29: 'hydraulics', 30: 'ice & rain protection', 31: 'indicating/recording', 32: 'landing gear', 33: 'lights', 34: 'navigation', 35: 'oxygen', 36: 'pneumatics', 38: 'water/waste', 45: 'central maintenance', 46: 'information systems', 49: 'APU', 52: 'doors', 71: 'engine', 72: 'engine', 73: 'engine fuel control', 74: 'ignition', 75: 'engine air', 76: 'engine controls', 77: 'engine indicating', 78: 'exhaust/reversers', 79: 'engine oil', 80: 'starting' };
function metarPlain(s) {
  const T = s.toUpperCase(); const st = T.match(/\b(?:METAR|SPECI|TAF)?\s*([A-Z]{4})\s+\d{6}Z/); const out = [];
  const w = T.match(/\b(\d{3}|VRB)(\d{2,3})(?:G(\d{2,3}))?KT\b/); if (w) out.push(w[1] === 'VRB' ? `variable wind ${+w[2]} kt` : +w[2] === 0 ? 'calm wind' : `wind from ${w[1]}° at ${+w[2]} kt${w[3] ? ` gusting ${+w[3]}` : ''}`);
  const v = T.match(/\s(\d{1,2}(?:\/\d)?)SM\b/) || T.match(/KT\s+(?:\d{3}V\d{3}\s+)?(\d{4})\s/); if (v) out.push(/SM/.test(v[0]) ? `visibility ${v[1]} mi` : +v[1] >= 9999 ? 'visibility 10 km+' : `visibility ${(+v[1] / 1000).toFixed(1)} km`);
  if (/\bCAVOK\b/.test(T)) out.push('clear skies, good visibility');
  const wx = { RA: 'rain', SN: 'snow', DZ: 'drizzle', TS: 'thunderstorms', FG: 'fog', BR: 'mist', HZ: 'haze', SH: 'showers', GR: 'hail', FZ: 'freezing' }; const ph = T.match(/\s([+-]?)(VC)?((?:TS|SH|FZ)?(?:RA|SN|DZ|FG|BR|HZ|GR)+)\b/); if (ph) out.push((ph[1] === '+' ? 'heavy ' : ph[1] === '-' ? 'light ' : '') + ph[3].match(/../g).map((x) => wx[x] || x).join(' '));
  const cl = [...T.matchAll(/\b(FEW|SCT|BKN|OVC)(\d{3})/g)].slice(0, 2).map((c) => `${{ FEW: 'a few', SCT: 'scattered', BKN: 'broken', OVC: 'overcast' }[c[1]]} clouds at ${(+c[2] * 100).toLocaleString()} ft`); out.push(...cl);
  const tt = T.match(/\s(M?\d{2})\/(M?\d{2})\s/); if (tt) out.push(`${parseInt(tt[1].replace('M', '-'), 10)}°C (dew point ${parseInt(tt[2].replace('M', '-'), 10)}°C)`);
  const q = T.match(/\bQ(\d{4})\b/) || T.match(/\bA(\d{4})\b/); if (q) out.push(q[0][0] === 'Q' ? `pressure ${q[1]} hPa` : `altimeter ${q[1].slice(0, 2)}.${q[1].slice(2)} inHg`);
  return out.length ? `${/TAF/.test(T) ? 'Forecast' : 'Weather'}${st ? ' at ' + apCity(st[1]) : ''}: ${out.join(', ')}.` : null;
}
function acarsPlain(d, m) { const s = acarsPlain0(d, m); return s.charAt(0).toUpperCase() + s.slice(1); }
function acarsPlain0(d, m) {
  if (d.kind === 'cpdlc') return acarsCpdlcPlain(d, m);
  const T = (d.txt || d.raw || '').toUpperCase(); const F = Object.fromEntries(d.fields); const who = whoOf(m); const ts = Date.parse(m.timestamp);
  if (d.kind === 'media') return !F.Status ? 'Automatic update about the aircraft’s radio connection.' : F.Status === 'Lost' ? 'The aircraft lost its connection on ' + radioLink(F.Link) + '.' : 'The aircraft connected using ' + radioLink(F.Link) + '.';
  if (d.kind === 'maint') return 'Automatic aircraft health report from ' + who + '. The equipment codes are intended for airline maintenance and cannot be translated here.';
  const dest = m.destinationAirport && /^[A-Z]{4}$/.test(m.destinationAirport) ? apCity(m.destinationAirport) : (F.Route || '').split(' → ')[1] ? apCity(F.Route.split(' → ')[1]) : null;
  const orig = m.departingAirport && /^[A-Z]{4}$/.test(m.departingAirport) ? apCity(m.departingAirport) : null;
  const gate = T.match(/\bGATE\s?([A-Z]?\d{1,3}[A-Z]?)\b/); const rwy = T.match(/\b(?:RWY|RUNWAY)\s?(\d{2}[LRC]?)\b/);
  const tLoc = (z) => { const mm = (z || '').match(/(\d{2}):(\d{2})Z/); return mm ? zLocal(mm[1] + mm[2], ts) : null; };
  if (/^\/[A-Z0-9]{7}\.(TI2|AT1|DR1|CR1|CC1|FPO|ADS)/.test(d.raw)) { const app = d.raw.match(/\.(TI2|AT1|DR1|CR1|CC1|FPO|ADS)/)[1]; const ap = d.raw.match(/\/([A-Z]{4})\.TI2|TI2\/\d{3}([A-Z]{4})/); const nm = { TI2: 'a request for the digital ATIS', AT1: 'a CPDLC message to/from air traffic control', DR1: 'a CPDLC disconnect from ATC', CR1: 'a CPDLC logon to ATC', CC1: 'a CPDLC connection confirm', FPO: 'flight-plan data', ADS: 'an ADS-C position contract' }[app];
    if (app === 'TI2' && /ATIS|RWY|INFO/.test(T)) { const inf = T.match(/\bATIS\s+([A-Z])\b|INFO(?:RMATION)?\s([A-Z])\b/); return `Digital ATIS${ap ? ' for ' + apCity(ap[1] || ap[2]) : ''}${inf ? `, information ${inf[1] || inf[2]}` : ''}${rwy ? `: runway ${rwy[1]} in use` : ''}${(metarPlain(T) || '').replace(/^Weather/, '; weather')}`.replace(/\.$/, '') + '.'; }
    return `${who} exchanged ${nm} (ARINC 622). The payload is compressed binary, so its exact contents can't be decoded here.`; }
  switch (d.kind) {
    case 'ping': return 'Automatic link keep-alive with no content.';
    case 'media': return `The datalink ${F.Status === 'Lost' ? 'lost' : 'switched to'} ${F.Link || 'another link'}${F.At ? ' at ' + (tLoc(F.At) || F.At) : ''}.`;
    case 'oooi': { const ev = { Out: 'pushed back from the gate', Off: 'took off', On: 'landed', In: 'arrived at the gate' }[F.Event]; const tl = tLoc(F.Time); if (ev) return `${who} ${ev}${tl ? ' at ' + tl : ''}${F.Event === 'Out' && rwy ? ` and is taxiing to runway ${rwy[1]}` : ''}${F.Event === 'Out' && dest ? `, bound for ${dest}` : F.Event === 'In' && dest ? ` in ${dest}` : ''}.`; return `${who} sent an automatic gate/runway time report${tl ? ' (' + tl + ')' : ''}.`; }
    case 'pos': return `${who} reported its position${F.Position ? ' at ' + F.Position : ''}${F.Altitude ? ', ' + F.Altitude : ''}${F['Outside air'] ? ', outside air ' + F['Outside air'] : ''}${F['Fuel on board'] ? ', fuel on board ' + F['Fuel on board'] : ''}${F.ETA ? `, ETA ${tLoc(F.ETA) || F.ETA}` : ''}${dest ? ` heading to ${dest}` : ''}.`;
    case 'eta': { const e = T.match(/\bETA\s?(\d{4})\b/); return `${who} now expects to arrive${dest ? ' in ' + dest : ''}${e ? ' at ' + (zLocal(e[1], ts) || e[1]) : ''}.`; }
    case 'wx': return metarPlain(T) || `Weather information sent to ${who}${F.METAR || F.TAF ? ' for ' + apCity(F.METAR || F.TAF) : ''}; the format isn't a standard METAR, so it's shown as sent.`;
    case 'atis': return `Airport information (ATIS)${F.Airport ? ' for ' + apCity(F.Airport) : ''}${F.Information ? ', information ' + F.Information : ''}${rwy ? `, runway ${rwy[1]} in use` : ''}.`;
    case 'cpdlc': { const c = T.match(/(CLIMB TO|DESCEND TO|MAINTAIN)\s+(FL\s?\d{3}|\d{3,5})/); const ct = T.match(/CONTACT ([A-Z ]+?)\s(\d{3}\.\d{1,3})/); const dr = T.match(/PROCEED DIRECT TO ([A-Z0-9]+)/);
      if (c) return `Air traffic control told ${who} to ${c[1].toLowerCase()} ${c[2].replace(/\s/, '')}.`; if (ct) return `ATC told ${who} to call ${expandText(ct[1])} on ${ct[2]}.`; if (dr) return `ATC cleared ${who} direct to waypoint ${dr[1]}.`; if (/WILCO/.test(T)) return `${who} told ATC "will comply".`; if (/UNABLE/.test(T)) return `${who} told ATC it is unable to comply.`; return `Text exchange between ${who} and air traffic control: ${expandText(d.txt || d.raw).slice(0, 160)}`; }
    case 'maint': { const ch = [...new Set([...T.matchAll(/\b(2[1-9]|3[0-8]|4[5-9]|5[2]|7[1-9]|80)-?\d{2}-?\d{2}\b/g)].map((x) => +x[1]))].filter((x) => ATA[x]); return `Automatic maintenance/engine report from ${who}${ch.length ? ' mentioning ' + ch.map((c) => `ATA ${c} (${ATA[c]})`).join(', ') : ''}. Fault and engine codes are airline/manufacturer-specific, so the details can't be decoded.`; }
  }
  if (/\bPDC\b|PRE-?DEPARTURE CLEARANCE|\bCLRD TO\b|CLEARED TO/.test(T)) { const to = T.match(/CLEARED TO\s+([A-Z]{4})|CLRD TO\s+([A-Z]{4})/); const sq = T.match(/\b(?:SQUAWK|SQK|XPDR|TRANSPONDER)\s?(\d{4})\b/); const al = T.match(/\b(?:MAINT(?:AIN)?|CLB|CLIMB)\s+(\d{3,5})\b/); const dp = T.match(/\b([A-Z]{4,6}\d)\s+(?:DEPARTURE|DEP|SID)\b|\b([A-Z]{4,6}\d)\.\w+/);
    return `Pre-departure clearance for ${who}${to ? ` to ${apCity(to[1] || to[2])}` : dest ? ` to ${dest}` : ''}${dp ? ` via the ${dp[1] || dp[2]} departure` : ''}${al ? `, initial altitude ${(+al[1]).toLocaleString()} ft` : ''}${sq ? `, squawk ${sq[1]}` : ''}.`; }
  if (gate && /ASSIGN|GATE CHANGE|ARR GATE|GATE INFO|YOUR GATE|GATE\s/.test(T) && T.length < 200) return `${who} was told ${/CHANGE/.test(T) ? 'about a gate change to' : 'its arrival gate:'} gate ${gate[1]}${dest ? ' at ' + dest : ''}.`;
  if (d.kind === 'text') return `In plain English: “${expandText(d.txt || d.raw)}”`;
  const fob = T.match(/\bFOB\s?(\d{3,6})\b/); if (fob) return `${who} reported ${(+fob[1]).toLocaleString()} (lb or kg) of fuel on board.`;
  if (/LOADSHEET|LOAD SHEET|\bZFW\b|\bTOW\b/.test(T)) return `Load/trim sheet for ${who} (weights and balance figures from the airline).`;
  if (/LANDING DATA|TAKEOFF DATA|T\/O DATA/.test(T)) return `Performance data sent to ${who}'s crew (${/LANDING/.test(T) ? 'landing' : 'take-off'} speeds and settings).`;
  if (readable(d.raw)) return `Airline system message to ${who}: ${expandText(d.txt || d.raw).slice(0, 180)}${(d.txt || d.raw).length > 180 ? '…' : ''}`;
  return `Airline-specific coded data from ${who}. Its format isn't public, so it can't be decoded into plain English.`;
}
// what makes a human message "fun": the kind of crew/dispatch banter shown on AvGeek channels (catering, passengers, jokes)
const FUN_RX = /\b(LOL|LMAO|HAHA+|JK|BEER|WINE|BOOZE|ALCOHOL|LIQUOR|VODKA|COFFEE|PIZZA|SNACKS?|COOKIES?|DONUTS?|CHOCOLATE|ICE ?CREAM|HUNGRY|STARVING|BIRTHDAY|CONGRAT\w*|RETIRE\w*|LAST FLIGHT|FIRST FLIGHT|YOUTUBE|TIKTOK|FAMOUS|DOG|CAT|PUPPY|KITTEN|BABY|PROPOSAL|PROPOSED|WEDDING|SANTA|HALLOWEEN|THANKSGIVING|CHRISTMAS|HAPPY|FUN|FUNNY|LUCKY|AWESOME|NICE|BEAUTIFUL|SUNSET|SUNRISE|AURORA|NORTHERN LIGHTS|HEADS UP|GLAD|HOME|TIRED|SLEEPY|BORED|COLD|HOT|SMELL\w*|POOP\w*|VOMIT\w*|PUKE\w*|LAV|TOILET|BLUETOOTH|PHONE|LAPTOP|BIRD|BALLOON|DRONE|UFO)\b/;
function acarsFun(d) { if (d.kind !== 'text') return 0; const T = (d.txt || '').toUpperCase(); return (T.match(new RegExp(FUN_RX.source, 'g')) || []).length; }
