// ---------------------------------------------------------------------------------------
// Static data: liveries (stylised colour schemes keyed by ICAO airline code), airports,
// aircraft type -> 3D model mapping, ACARS label glossary.
// Liveries are hand-made approximations of each operator's real paint scheme (colours,
// tail motif, titles). They are not official artwork.
// ---------------------------------------------------------------------------------------
// tail: {k: kind, c: colours}. kinds: grad, bands (horizontal), vbands, disc, text, arc,
// leaf, heart, globe, widget, flag, speedmarque, crane, mosaic, sun, roo, star, swoosh
const LIVERIES = {
  UAL: { n: 'United Airlines', body: '#f4f6f8', belly: '#0b2f6b', beltY: -0.05, tail: { k: 'globe', c: ['#0b2f6b', '#1d6fd8', '#ffffff'] }, title: 'UNITED', tc: '#0b2f6b', eng: '#0b2f6b' },
  DAL: { n: 'Delta Air Lines', body: '#f5f6f8', belly: '#0b2a5b', beltY: -0.15, tail: { k: 'widget', c: ['#0b2a5b', '#c8102e', '#8a0a1f'] }, title: 'DELTA', tc: '#0b2a5b', eng: '#0b2a5b' },
  AAL: { n: 'American Airlines', body: '#c9ced4', belly: '#aab0b7', metal: 0.7, tail: { k: 'vbands', c: ['#0a3d91', '#ffffff', '#c8102e', '#ffffff', '#c8102e', '#ffffff', '#c8102e'] }, title: 'American', tc: '#0a3d91', eng: '#b9bec4' },
  SWA: { n: 'Southwest Airlines', body: '#304cb2', belly: '#304cb2', top: '#304cb2', tail: { k: 'bands', c: ['#304cb2', '#c4161c', '#fdb913', '#304cb2'] }, title: 'Southwest', tc: '#ffffff', eng: '#304cb2', heartBelly: true },
  JBU: { n: 'JetBlue', body: '#f4f6f8', belly: '#0033a0', beltY: -0.25, tail: { k: 'mosaic', c: ['#0033a0', '#1e90ff', '#5ab4f0', '#002060'] }, title: 'jetBlue', tc: '#0033a0', eng: '#0033a0' },
  ASA: { n: 'Alaska Airlines', body: '#f5f6f8', belly: '#f5f6f8', tail: { k: 'arc', c: ['#01426a', '#00a6a6', '#7ac143'] }, title: 'Alaska', tc: '#01426a', eng: '#01426a', cheat: '#00a6a6' },
  NKS: { n: 'Spirit Airlines', body: '#ffd200', belly: '#ffd200', tail: { k: 'grad', c: ['#ffd200', '#ffd200'] }, title: 'spirit', tc: '#000000', eng: '#ffd200' },
  FFT: { n: 'Frontier Airlines', body: '#f5f6f8', belly: '#1b5e20', tail: { k: 'grad', c: ['#2e7d32', '#1b5e20'] }, title: 'FRONTIER', tc: '#1b5e20', eng: '#f5f6f8' },
  HAL: { n: 'Hawaiian Airlines', body: '#f5f6f8', belly: '#f5f6f8', tail: { k: 'grad', c: ['#7b2b83', '#d4145a'] }, title: 'Hawaiian', tc: '#4b1e6e', eng: '#4b1e6e', cheat: '#7b2b83' },
  SKW: { n: 'SkyWest Airlines', body: '#f5f6f8', belly: '#cfd4da', tail: { k: 'grad', c: ['#0d2240', '#0d2240'] }, title: 'SkyWest', tc: '#0d2240', eng: '#cfd4da' },
  ENY: { n: 'Envoy (American Eagle)', body: '#c9ced4', belly: '#aab0b7', tail: { k: 'vbands', c: ['#0a3d91', '#ffffff', '#c8102e', '#ffffff', '#c8102e'] }, title: 'American Eagle', tc: '#0a3d91', eng: '#b9bec4' },
  RPA: { n: 'Republic Airways', body: '#f5f6f8', belly: '#f5f6f8', tail: { k: 'grad', c: ['#003a70', '#003a70'] }, title: 'REPUBLIC', tc: '#003a70' },
  ACA: { n: 'Air Canada', body: '#f5f6f8', belly: '#111111', beltY: -0.3, tail: { k: 'leaf', c: ['#111111', '#d22630'] }, title: 'AIR CANADA', tc: '#111111', eng: '#111111' },
  WJA: { n: 'WestJet', body: '#f5f6f8', belly: '#f5f6f8', tail: { k: 'swoosh', c: ['#00205b', '#00a6ce'] }, title: 'WESTJET', tc: '#00205b', eng: '#00205b' },
  BAW: { n: 'British Airways', body: '#f5f6f8', belly: '#1b2f6e', beltY: -0.2, tail: { k: 'speedmarque', c: ['#1b2f6e', '#c8102e', '#ffffff'] }, title: 'BRITISH AIRWAYS', tc: '#1b2f6e', eng: '#1b2f6e', cheat: '#c8102e' },
  VIR: { n: 'Virgin Atlantic', body: '#e9ebee', belly: '#e9ebee', tail: { k: 'grad', c: ['#a01a4a', '#d4214f'] }, title: 'virgin atlantic', tc: '#a01a4a', eng: '#a01a4a' },
  AFR: { n: 'Air France', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'vbands', c: ['#ffffff', '#002157', '#002157', '#ffffff', '#ed2939'] }, title: 'AIRFRANCE', tc: '#002157' },
  KLM: { n: 'KLM', body: '#00a1de', belly: '#f2f4f6', beltY: -0.25, top: '#00a1de', tail: { k: 'text', c: ['#00a1de', '#ffffff'], t: 'KLM' }, title: 'KLM', tc: '#ffffff', eng: '#00a1de' },
  DLH: { n: 'Lufthansa', body: '#f4f5f7', belly: '#f4f5f7', tail: { k: 'crane', c: ['#05164d', '#ffffff'] }, title: 'Lufthansa', tc: '#05164d', eng: '#05164d' },
  SWR: { n: 'SWISS', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'flag', c: ['#e2001a', '#ffffff'] }, title: 'SWISS', tc: '#111111' },
  AUA: { n: 'Austrian', body: '#f6f7f9', belly: '#c8102e', beltY: -0.35, tail: { k: 'bands', c: ['#c8102e', '#ffffff', '#c8102e'] }, title: 'Austrian', tc: '#c8102e' },
  SAS: { n: 'SAS Scandinavian', body: '#f2f3f5', belly: '#f2f3f5', tail: { k: 'grad', c: ['#000f6b', '#000f6b'] }, title: 'SAS', tc: '#000f6b', eng: '#9aa3ad' },
  FIN: { n: 'Finnair', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'text', c: ['#0b1560', '#ffffff'], t: 'F' }, title: 'FINNAIR', tc: '#0b1560' },
  IBE: { n: 'Iberia', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'bands', c: ['#d7192d', '#ffc700', '#d7192d'] }, title: 'IBERIA', tc: '#d7192d' },
  VLG: { n: 'Vueling', body: '#f6f7f9', belly: '#e6e6e6', tail: { k: 'grad', c: ['#ffcc00', '#ffcc00'] }, title: 'vueling', tc: '#333333', eng: '#ffcc00' },
  ITY: { n: 'ITA Airways', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#0b3d91', '#0b3d91'] }, title: 'ITA', tc: '#0b3d91' },
  TAP: { n: 'TAP Air Portugal', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'swoosh', c: ['#00a650', '#e30613'] }, title: 'TAP', tc: '#00a650' },
  EIN: { n: 'Aer Lingus', body: '#f6f7f9', belly: '#00866b', beltY: -0.3, tail: { k: 'grad', c: ['#00866b', '#1fb39c'] }, title: 'Aer Lingus', tc: '#00866b' },
  RYR: { n: 'Ryanair', body: '#f6f7f9', belly: '#073590', beltY: -0.35, tail: { k: 'grad', c: ['#073590', '#073590'] }, title: 'RYANAIR', tc: '#073590', eng: '#073590' },
  EZY: { n: 'easyJet', body: '#f6f7f9', belly: '#ff6600', beltY: -0.45, tail: { k: 'grad', c: ['#ff6600', '#ff6600'] }, title: 'easyJet', tc: '#ff6600', eng: '#ff6600' },
  WZZ: { n: 'Wizz Air', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'swoosh', c: ['#c6007e', '#2a1a6e'] }, title: 'WIZZ', tc: '#c6007e' },
  THY: { n: 'Turkish Airlines', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'disc', c: ['#c8102e', '#ffffff'] }, title: 'TURKISH AIRLINES', tc: '#1b2f4f', eng: '#c8102e' },
  PGT: { n: 'Pegasus', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#fdb913', '#e8a400'] }, title: 'Pegasus', tc: '#222222' },
  UAE: { n: 'Emirates', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'flag', c: ['#00843d', '#ffffff', '#111111', '#d71a21'] }, title: 'Emirates', tc: '#d71a21', eng: '#f6f7f9' },
  QTR: { n: 'Qatar Airways', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#5c0632', '#7a0a42'] }, title: 'QATAR', tc: '#5c0632', eng: '#5c0632' },
  ETD: { n: 'Etihad', body: '#ece6dc', belly: '#ece6dc', tail: { k: 'grad', c: ['#b5945a', '#8a6d3b'] }, title: 'ETIHAD', tc: '#8a6d3b' },
  SVA: { n: 'Saudia', body: '#f1ece2', belly: '#f1ece2', tail: { k: 'grad', c: ['#1c6b56', '#1c6b56'] }, title: 'SAUDIA', tc: '#1c6b56', cheat: '#1c6b56' },
  ELY: { n: 'El Al', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#1b3a8c', '#1b3a8c'] }, title: 'EL AL', tc: '#1b3a8c', cheat: '#1b3a8c' },
  SIA: { n: 'Singapore Airlines', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'bands', c: ['#1d2a64', '#fcb130', '#1d2a64'] }, title: 'SINGAPORE AIRLINES', tc: '#1d2a64', cheat: '#1d2a64' },
  CPA: { n: 'Cathay Pacific', body: '#f6f7f9', belly: '#9ca4ab', beltY: -0.3, tail: { k: 'grad', c: ['#005d63', '#005d63'] }, title: 'CATHAY PACIFIC', tc: '#005d63', eng: '#9ca4ab' },
  JAL: { n: 'Japan Airlines', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'sun', c: ['#ffffff', '#cc0000'] }, title: 'JAPAN AIRLINES', tc: '#111111' },
  ANA: { n: 'All Nippon Airways', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#13448f', '#13448f'] }, title: 'ANA', tc: '#13448f', cheat: '#00a0e0' },
  KAL: { n: 'Korean Air', body: '#a8d4e8', belly: '#cfd4d8', beltY: -0.35, top: '#a8d4e8', tail: { k: 'disc', c: ['#a8d4e8', '#c8102e', '#003f87'] }, title: 'KOREAN AIR', tc: '#003f87' },
  AAR: { n: 'Asiana', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'bands', c: ['#c1a26a', '#e60012', '#ffd400', '#1e2f6e', '#c1a26a'] }, title: 'ASIANA', tc: '#5a5a5a' },
  CES: { n: 'China Eastern', body: '#f6f7f9', belly: '#1a3b8c', beltY: -0.3, tail: { k: 'disc', c: ['#ffffff', '#c8102e', '#1a3b8c'] }, title: 'CHINA EASTERN', tc: '#1a3b8c' },
  CSN: { n: 'China Southern', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#2b74b8', '#2b74b8'] }, title: 'CHINA SOUTHERN', tc: '#2b74b8' },
  CCA: { n: 'Air China', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'disc', c: ['#ffffff', '#c8102e'] }, title: 'AIR CHINA', tc: '#111111' },
  EVA: { n: 'EVA Air', body: '#f6f7f9', belly: '#2f5d50', beltY: -0.3, tail: { k: 'grad', c: ['#2f5d50', '#2f5d50'] }, title: 'EVA AIR', tc: '#2f5d50', cheat: '#f7941d' },
  CAL: { n: 'China Airlines', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#e57ba5', '#c8102e'] }, title: 'CHINA AIRLINES', tc: '#1b3a8c' },
  QFA: { n: 'Qantas', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'roo', c: ['#e0001b', '#ffffff'] }, title: 'QANTAS', tc: '#e0001b' },
  ANZ: { n: 'Air New Zealand', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#111111', '#111111'] }, title: 'AIR NEW ZEALAND', tc: '#111111', eng: '#111111' },
  VOZ: { n: 'Virgin Australia', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#c8102e', '#5a0c2c'] }, title: 'virgin australia', tc: '#5a0c2c' },
  AVA: { n: 'Avianca', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#da291c', '#da291c'] }, title: 'avianca', tc: '#da291c' },
  LAN: { n: 'LATAM', body: '#f6f7f9', belly: '#1b0088', beltY: -0.35, tail: { k: 'swoosh', c: ['#1b0088', '#e8114b'] }, title: 'LATAM', tc: '#1b0088', eng: '#1b0088' },
  GLO: { n: 'GOL', body: '#f6f7f9', belly: '#ff6b00', beltY: -0.4, tail: { k: 'grad', c: ['#ff6b00', '#ff6b00'] }, title: 'GOL', tc: '#ff6b00' },
  AZU: { n: 'Azul', body: '#f6f7f9', belly: '#003da5', beltY: -0.35, tail: { k: 'grad', c: ['#003da5', '#003da5'] }, title: 'Azul', tc: '#003da5' },
  CMP: { n: 'Copa Airlines', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#0032a0', '#0032a0'] }, title: 'COPA', tc: '#0032a0', cheat: '#c99700' },
  AMX: { n: 'Aeromexico', body: '#f6f7f9', belly: '#0b2343', beltY: -0.35, tail: { k: 'grad', c: ['#0b2343', '#0b2343'] }, title: 'AEROMEXICO', tc: '#0b2343', eng: '#0b2343' },
  VIV: { n: 'Viva Aerobus', body: '#f6f7f9', belly: '#00a651', beltY: -0.4, tail: { k: 'grad', c: ['#00a651', '#ffd200'] }, title: 'viva', tc: '#00a651' },
  VOI: { n: 'Volaris', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#a12a8e', '#00a3e0'] }, title: 'volaris', tc: '#a12a8e' },
  ETH: { n: 'Ethiopian', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'bands', c: ['#078930', '#fcdd09', '#da121a'] }, title: 'Ethiopian', tc: '#078930' },
  KQA: { n: 'Kenya Airways', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'bands', c: ['#111111', '#c8102e', '#006b3f'] }, title: 'Kenya Airways', tc: '#c8102e' },
  SAA: { n: 'South African Airways', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'flag', c: ['#007a4d', '#de3831', '#002395', '#ffb612'] }, title: 'SOUTH AFRICAN', tc: '#002395' },
  MSR: { n: 'EgyptAir', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#0d2a5c', '#0d2a5c'] }, title: 'EGYPTAIR', tc: '#0d2a5c' },
  RAM: { n: 'Royal Air Maroc', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'star', c: ['#c8102e', '#006233'] }, title: 'ROYAL AIR MAROC', tc: '#c8102e' },
  AIC: { n: 'Air India', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#c8102e', '#8a0a1f'] }, title: 'AIR INDIA', tc: '#c8102e', cheat: '#c99700' },
  IGO: { n: 'IndiGo', body: '#f6f7f9', belly: '#001b94', beltY: -0.4, tail: { k: 'grad', c: ['#001b94', '#001b94'] }, title: 'IndiGo', tc: '#001b94' },
  FDX: { n: 'FedEx Express', body: '#f6f7f9', belly: '#9aa1a8', beltY: -0.3, top: '#4d148c', tail: { k: 'grad', c: ['#4d148c', '#4d148c'] }, title: 'FedEx', tc: '#ff6600', eng: '#9aa1a8' },
  UPS: { n: 'UPS Airlines', body: '#351c15', belly: '#c8ccd0', beltY: -0.1, top: '#351c15', tail: { k: 'grad', c: ['#351c15', '#351c15'] }, title: 'UPS', tc: '#ffb500', eng: '#c8ccd0' },
  GTI: { n: 'Atlas Air', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#1b3a8c', '#1b3a8c'] }, title: 'ATLAS', tc: '#1b3a8c' },
  DHK: { n: 'DHL', body: '#ffcc00', belly: '#ffcc00', top: '#ffcc00', tail: { k: 'grad', c: ['#ffcc00', '#ffcc00'] }, title: 'DHL', tc: '#d40511', cheat: '#d40511' },
  BCS: { n: 'DHL (EAT Leipzig)', body: '#ffcc00', belly: '#ffcc00', top: '#ffcc00', tail: { k: 'grad', c: ['#ffcc00', '#ffcc00'] }, title: 'DHL', tc: '#d40511', cheat: '#d40511' },
  ABX: { n: 'ABX Air', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#c8102e', '#c8102e'] }, title: 'ABX', tc: '#111111' },
  CLX: { n: 'Cargolux', body: '#f6f7f9', belly: '#9aa1a8', tail: { k: 'grad', c: ['#c8102e', '#7a0a12'] }, title: 'CARGOLUX', tc: '#555555' },
  AAY: { n: 'Allegiant', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'sun', c: ['#00467f', '#f7a800'] }, title: 'Allegiant', tc: '#00467f' },
  SCX: { n: 'Sun Country', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#f58220', '#b33a0e'] }, title: 'sun country', tc: '#1d2a64' },
  MXY: { n: 'Breeze Airways', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#0b2341', '#0b2341'] }, title: 'BREEZE', tc: '#0b2341' },
  // business-jet operators (bizjets / "PJs")
  EJA: { n: 'NetJets', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'bands', c: ['#f6f7f9', '#1c2a48', '#a1a8b0'] }, title: 'NetJets', tc: '#1c2a48', cheat: '#1c2a48' },
  NJE: { n: 'NetJets Europe', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'bands', c: ['#f6f7f9', '#1c2a48', '#a1a8b0'] }, title: 'NetJets', tc: '#1c2a48', cheat: '#1c2a48' },
  LXJ: { n: 'Flexjet', body: '#3a3d42', belly: '#3a3d42', top: '#3a3d42', tail: { k: 'grad', c: ['#3a3d42', '#7a1520'] }, title: 'FLEXJET', tc: '#c9cdd2' },
  VJT: { n: 'VistaJet', body: '#c4c8cd', belly: '#c4c8cd', top: '#c4c8cd', tail: { k: 'grad', c: ['#c4c8cd', '#c8102e'] }, title: 'VISTAJET', tc: '#c8102e', cheat: '#c8102e' },
  XOJ: { n: 'XOJET', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#111111', '#111111'] }, title: 'XO', tc: '#111111' },
  GAJ: { n: 'Wheels Up (Gama)', body: '#0b1f3a', belly: '#0b1f3a', top: '#0b1f3a', tail: { k: 'grad', c: ['#0b1f3a', '#0b1f3a'] }, title: 'WHEELS UP', tc: '#ffffff' },
  // military / government (grey schemes)
  RCH: { n: 'US Air Force (Reach)', body: '#7f868c', belly: '#7f868c', top: '#7f868c', tail: { k: 'grad', c: ['#6f767c', '#6f767c'] }, title: '', tc: '#333333', eng: '#7f868c' },
};
// callsign prefixes that don't match the ICAO code we key by
const CALLSIGN_ALIAS = { AAL: 'AAL', EDV: 'DAL', SKW: 'SKW', ASH: 'UAL', GJS: 'UAL', ENY: 'ENY', PDT: 'AAL', JIA: 'AAL', QXE: 'ASA', CPZ: 'DAL', RPA: 'RPA', AZA: 'ITY', DLA: 'DLH', CLH: 'DLH', CFG: 'DLH', EWG: 'DLH', BEL: 'DLH', SXS: 'THY', EJU: 'EZY', EZS: 'EZY', RUK: 'RYR', TOM: 'TUI', CJT: 'ACA', JZA: 'ACA', ROU: 'ACA', TAM: 'LAN', LPE: 'LAN', ARE: 'AVA', SLM: 'SLM', GTI: 'GTI', PAC: 'GTI', DHX: 'DHK', DAE: 'DHK', DHL: 'DHK', UAE: 'UAE', NJE: 'NJE', EJA: 'EJA', KAP: 'KAP', TVF: 'AFR', HOP: 'AFR', KLC: 'KLM', CXA: 'CES', CHH: 'CCA', TTW: 'EVA', JTA: 'JAL', AKX: 'ANA', JJP: 'JAL', NZM: 'ANZ', QLK: 'QFA', JST: 'QFA', ESR: 'IGO' };
const TUI = { n: 'TUI', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#70cbf4', '#1a5fa8'] }, title: 'TUI', tc: '#d40e14' };
LIVERIES.TUI = TUI;
const GENERIC_LIVERY = { n: '', body: '#f4f5f7', belly: '#eceef1', tail: { k: 'grad', c: ['#eef0f3', '#d9dde2'] }, title: '', tc: '#333', generic: true };
const BIZJET_GENERIC = { n: '', body: '#f6f7f9', belly: '#f6f7f9', tail: { k: 'grad', c: ['#f6f7f9', '#f6f7f9'] }, title: '', tc: '#333', cheat: '#3b4250', cheat2: '#a3784a', generic: true };

// ICAO type designator -> model key. A = amvlab (CC BY 4.0), F = Flightradar24 repo (GPL-2.0)
const MODELS = {
  A320: { src: 'A', file: 'A320', len: 37.6, span: 35.8 },
  B737: { src: 'A', file: 'B737', len: 39.5, span: 35.9 },
  A350: { src: 'A', file: 'A350', len: 66.8, span: 64.8 },
  A380: { src: 'A', file: 'A380', len: 72.7, span: 79.8 },
  B787: { src: 'A', file: 'B787', len: 56.7, span: 60.1 },
  b744: { src: 'F', file: 'b744', len: 70.7, span: 64.4 },
  b748: { src: 'F', file: 'b748', len: 76.3, span: 68.4 },
  b772: { src: 'F', file: 'b772', len: 63.7, span: 60.9 },
  b773: { src: 'F', file: 'b773', len: 73.9, span: 64.8 },
  b763: { src: 'F', file: 'b763', len: 54.9, span: 47.6 },
  a332: { src: 'F', file: 'a332', len: 58.8, span: 60.3 },
  a343: { src: 'F', file: 'a343', len: 63.7, span: 60.3 },
  crj900: { src: 'F', file: 'crj900', len: 36.2, span: 24.9 },
  e190: { src: 'F', file: 'e190', len: 36.2, span: 28.7 },
  cs300: { src: 'F', file: 'cs300', len: 38.7, span: 35.1 },
  q400: { src: 'F', file: 'q400', len: 32.8, span: 28.4 },
  atr42: { src: 'F', file: 'atr42', len: 27.2, span: 27.1 },
  citation: { src: 'F', file: 'citation', len: 15.6, span: 15.9 },
  bae146: { src: 'F', file: 'bae146', len: 28.6, span: 26.3 },
  pa28: { src: 'F', file: 'pa28', len: 7.3, span: 10.7 },
  heli: { src: 'F', file: 'heli', len: 10.2, span: 10.2 },
  // d14: CGTrader airliners baked in Blender 5.2 LTS (gear stripped, Contrail animates its own), KTX2 + meshopt, 3 LODs
  b38m: { src: 'L', file: 'b38m', len: 39.5, span: 35.9 },
  b74s: { src: 'L', file: 'b74s', len: 56.3, span: 59.6, keepLivery: /^KAL/ }, // Korean Air paint from the model (editorial licence, private use)
};
const TYPE_MAP = [
  [/^(A318|A319|A320|A321|A19N|A20N|A21N)$/, 'A320'],
  [/^(B37M|B38M|B39M|B3XM)$/, 'b38m'],
  [/^(B73[1-9]|B752|B753|B712|MD8\d|MD90)$/, 'B737'],
  [/^(A359|A35K)$/, 'A350'], [/^A38\d$/, 'A380'], [/^(B788|B789|B78X)$/, 'B787'],
  [/^(B74S)$/, 'b74s'], [/^(B741|B742|B743|B744|B74R)$/, 'b744'], [/^(B748)$/, 'b748'],
  [/^(B772|B77L|B778)$/, 'b772'], [/^(B773|B77W|B779)$/, 'b773'],
  [/^(B762|B763|B764|A306|A30B|A310)$/, 'b763'],
  [/^(A332|A333|A338|A339|A337|MD11|DC10)$/, 'a332'], [/^(A342|A343|A345|A346)$/, 'a343'],
  [/^(CRJ\d|CRJX|CRJ)$/, 'crj900'], [/^(E170|E75L|E75S|E190|E195|E290|E295|E145|E135|E140)$/, 'e190'],
  [/^(BCS1|BCS3)$/, 'cs300'], [/^(DH8[A-D]|AT4\d|AT7\d|AT76|SF34|JS41|D328|SB20)$/, 'q400'],
  [/^(B461|B462|B463|RJ70|RJ85|RJ1H)$/, 'bae146'],
  [/^(C25[ABCM]|C500|C501|C510|C525|C550|C55B|C560|C56X|C650|C680|C68A|C700|C750|CL30|CL35|CL60|GL5T|GL7T|GLEX|GLF\d|G150|G200|G280|FA\d\w|F2TH|F900|FA7X|FA8X|LJ\d\d|E50P|E55P|E545|E550|PRM1|HDJT|PC24|H25B|BE40|SF50|EA50|GALX|ASTR|WW24)$/, 'citation'],
  [/^(C1\d\d|C2\d\d|P28\w|PA\d\d|SR2\d|DA\d\d|BE\d\d|M20P|PC12|TBM\d|C208|C206|C210|DHC\d|AA5|PA46|P46T|TBM)$/, 'pa28'],
  [/^(EC\d\d|AS\d\d|H\d\d\d?|B06|B407|B412|B429|R44|R66|R22|S76|S92|A109|A119|A139|A169|AW\d+|BK17|EC35|EC45|H60|UH1|MD52|MD60)$/, 'heli'],
];
function modelForType(t, cat) {
  if (t) for (const [re, k] of TYPE_MAP) if (re.test(t)) return k;
  if (cat === 'A7') return 'heli';
  if (cat === 'A1') return 'pa28';
  if (cat === 'A2') return 'citation';
  if (cat === 'A5') return 'b744';
  if (cat === 'A4') return 'b763';
  return 'A320';
}
const BIZ_TYPES = /^(C25[ABCM]|C5\d\w|C56X|C650|C680|C68A|C700|C750|CL30|CL35|CL60|GL5T|GL7T|GLEX|GLF\d|G150|G200|G280|FA\d\w|F2TH|F900|FA7X|FA8X|LJ\d\d|E50P|E55P|E545|E550|PRM1|HDJT|PC24|H25B|BE40|SF50|EA50|GALX|ASTR)$/;

const TYPE_NAMES = {
  A318: 'Airbus A318', A319: 'Airbus A319', A320: 'Airbus A320', A321: 'Airbus A321', A19N: 'Airbus A319neo', A20N: 'Airbus A320neo', A21N: 'Airbus A321neo',
  A332: 'Airbus A330-200', A333: 'Airbus A330-300', A339: 'Airbus A330-900neo', A338: 'Airbus A330-800neo', A359: 'Airbus A350-900', A35K: 'Airbus A350-1000', A388: 'Airbus A380-800',
  A343: 'Airbus A340-300', A346: 'Airbus A340-600', BCS1: 'Airbus A220-100', BCS3: 'Airbus A220-300',
  B737: 'Boeing 737-700', B738: 'Boeing 737-800', B739: 'Boeing 737-900', B38M: 'Boeing 737 MAX 8', B39M: 'Boeing 737 MAX 9', B37M: 'Boeing 737 MAX 7', B3XM: 'Boeing 737 MAX 10',
  B752: 'Boeing 757-200', B753: 'Boeing 757-300', B762: 'Boeing 767-200', B763: 'Boeing 767-300', B764: 'Boeing 767-400', B772: 'Boeing 777-200', B77L: 'Boeing 777-200LR', B773: 'Boeing 777-300', B77W: 'Boeing 777-300ER', B778: 'Boeing 777-8', B779: 'Boeing 777-9',
  B788: 'Boeing 787-8', B789: 'Boeing 787-9', B78X: 'Boeing 787-10', B744: 'Boeing 747-400', B748: 'Boeing 747-8', B712: 'Boeing 717',
  CRJ2: 'Bombardier CRJ200', CRJ7: 'Bombardier CRJ700', CRJ9: 'Bombardier CRJ900', CRJX: 'Bombardier CRJ1000', E170: 'Embraer E170', E75L: 'Embraer E175', E75S: 'Embraer E175', E190: 'Embraer E190', E195: 'Embraer E195', E290: 'Embraer E190-E2', E295: 'Embraer E195-E2', E145: 'Embraer ERJ-145',
  DH8D: 'De Havilland Dash 8-400', AT72: 'ATR 72', AT75: 'ATR 72-500', AT76: 'ATR 72-600', AT45: 'ATR 42-500', MD11: 'McDonnell Douglas MD-11',
  C68A: 'Cessna Citation Latitude', C700: 'Cessna Citation Longitude', C56X: 'Cessna Citation Excel', C25B: 'Cessna Citation CJ3', C25C: 'Cessna Citation CJ4', C680: 'Cessna Citation Sovereign', C750: 'Cessna Citation X', E55P: 'Embraer Phenom 300', E50P: 'Embraer Phenom 100', CL30: 'Bombardier Challenger 300', CL35: 'Bombardier Challenger 350', CL60: 'Bombardier Challenger 600', GLEX: 'Bombardier Global Express', GL7T: 'Bombardier Global 7500', GL5T: 'Bombardier Global 5000', GLF4: 'Gulfstream IV', GLF5: 'Gulfstream V', GLF6: 'Gulfstream G650', G280: 'Gulfstream G280', FA7X: 'Dassault Falcon 7X', FA8X: 'Dassault Falcon 8X', F2TH: 'Dassault Falcon 2000', PC24: 'Pilatus PC-24', PC12: 'Pilatus PC-12', LJ45: 'Learjet 45', LJ75: 'Learjet 75', H25B: 'Hawker 800', HDJT: 'HondaJet', SF50: 'Cirrus Vision Jet',
  C172: 'Cessna 172', C182: 'Cessna 182', P28A: 'Piper PA-28', SR22: 'Cirrus SR22', C208: 'Cessna Caravan', B06: 'Bell 206', EC35: 'Airbus H135', EC45: 'Airbus H145', A139: 'Leonardo AW139', R44: 'Robinson R44',
  C17: 'Boeing C-17 Globemaster III', C130: 'Lockheed C-130 Hercules', K35R: 'Boeing KC-135',
};

// ACARS label glossary (ARINC 618/620 common labels)
const ACARS_LABELS = {
  'H1': 'Free text / datalink (HFDL or crew message)', '_d': 'General response (no info)', 'Q0': 'Link test', 'SA': 'Media advisory', '5Z': 'Airline designated downlink',
  '10': 'Out (gate departure)', '11': 'Off (takeoff)', '12': 'On (landing)', '13': 'In (gate arrival)', '14': 'ETA report', '15': 'Flight status', '16': 'Weather / position', '20': 'Delay report',
  '80': 'Airline-defined (position/weather)', '83': 'Position report', 'B9': 'ATIS request', 'B6': 'ADS-C', 'BA': 'CPDLC', 'A9': 'ATIS', 'A6': 'ADS-C request', 'AA': 'CPDLC uplink',
  'QQ': 'Free text', 'QP': 'Out report', 'QQ ': 'Out', 'QR': 'On report', 'QS': 'In report', 'C1': 'Cabin to ground', 'RA': 'Printer message (uplink)', '4A': 'Latest NOTAMs', '4N': 'Airline defined',
  '37': 'Airline defined', '2Z': 'Airline defined', 'MA': 'Media advisory', '44': 'Position / fuel', '21': 'Position report', '22': 'Position / ETA', '8E': 'ETA', '5U': 'Weather request', '7A': 'Airline defined',
};

// Major airports (ICAO, IATA, name, city, lat, lon)
const AIRPORTS = [
  ['KATL','ATL','Hartsfield–Jackson','Atlanta',33.6407,-84.4277],['KLAX','LAX','Los Angeles Intl','Los Angeles',33.9416,-118.4085],['KORD','ORD',"O'Hare Intl",'Chicago',41.9742,-87.9073],['KMDW','MDW','Midway Intl','Chicago',41.7868,-87.7522],
  ['KDFW','DFW','Dallas/Fort Worth Intl','Dallas',32.8998,-97.0403],['KDEN','DEN','Denver Intl','Denver',39.8561,-104.6737],['KJFK','JFK','John F. Kennedy Intl','New York',40.6413,-73.7781],['KEWR','EWR','Newark Liberty Intl','Newark',40.6895,-74.1745],
  ['KLGA','LGA','LaGuardia','New York',40.7769,-73.874],['KSFO','SFO','San Francisco Intl','San Francisco',37.6213,-122.379],['KSEA','SEA','Seattle–Tacoma Intl','Seattle',47.4502,-122.3088],['KLAS','LAS','Harry Reid Intl','Las Vegas',36.084,-115.1537],
  ['KMCO','MCO','Orlando Intl','Orlando',28.4312,-81.3081],['KMIA','MIA','Miami Intl','Miami',25.7959,-80.287],['KCLT','CLT','Charlotte Douglas','Charlotte',35.2144,-80.9473],['KPHX','PHX','Phoenix Sky Harbor','Phoenix',33.4342,-112.0116],
  ['KIAH','IAH','George Bush Intcntl','Houston',29.9902,-95.3368],['KBOS','BOS','Logan Intl','Boston',42.3656,-71.0096],['KMSP','MSP','Minneapolis–St Paul','Minneapolis',44.8848,-93.2223],['KDTW','DTW','Detroit Metro','Detroit',42.2162,-83.3554],
  ['KPHL','PHL','Philadelphia Intl','Philadelphia',39.8744,-75.2424],['KIAD','IAD','Washington Dulles','Washington',38.9531,-77.4565],['KDCA','DCA','Reagan National','Washington',38.8512,-77.0402],['KBWI','BWI','Baltimore/Washington','Baltimore',39.1774,-76.6684],
  ['KSLC','SLC','Salt Lake City Intl','Salt Lake City',40.7899,-111.9791],['KSAN','SAN','San Diego Intl','San Diego',32.7338,-117.1933],['KTPA','TPA','Tampa Intl','Tampa',27.9755,-82.5332],['KPDX','PDX','Portland Intl','Portland',45.5898,-122.5951],
  ['KBNA','BNA','Nashville Intl','Nashville',36.1263,-86.6774],['KAUS','AUS','Austin–Bergstrom','Austin',30.1975,-97.6664],['KSTL','STL','St. Louis Lambert','St. Louis',38.7487,-90.37],['KMCI','MCI','Kansas City Intl','Kansas City',39.2976,-94.7139],
  ['KMKE','MKE','Milwaukee Mitchell','Milwaukee',42.9472,-87.8966],['KMSY','MSY','New Orleans Intl','New Orleans',29.9934,-90.258],['KHNL','HNL','Daniel K. Inouye Intl','Honolulu',21.3187,-157.9225],['PANC','ANC','Ted Stevens Anchorage','Anchorage',61.1743,-149.9963],
  ['KFLL','FLL','Fort Lauderdale–Hollywood','Fort Lauderdale',26.0742,-80.1506],['KDAL','DAL','Dallas Love Field','Dallas',32.8471,-96.8518],['KHOU','HOU','William P. Hobby','Houston',29.6454,-95.2789],['KOAK','OAK','Oakland Intl','Oakland',37.7126,-122.2197],
  ['KSJC','SJC','San José Intl','San Jose',37.3639,-121.9289],['KRDU','RDU','Raleigh–Durham','Raleigh',35.8801,-78.788],['KCVG','CVG','Cincinnati/N. Kentucky','Cincinnati',39.0489,-84.6678],['KIND','IND','Indianapolis Intl','Indianapolis',39.7173,-86.2944],
  ['KCLE','CLE','Cleveland Hopkins','Cleveland',41.4058,-81.8539],['KPIT','PIT','Pittsburgh Intl','Pittsburgh',40.4915,-80.2329],['KTEB','TEB','Teterboro','Teterboro',40.8501,-74.0608],['KVNY','VNY','Van Nuys','Los Angeles',34.2098,-118.49],
  ['KPWK','PWK','Chicago Executive','Wheeling',42.1142,-87.9015],['KSDL','SDL','Scottsdale','Scottsdale',33.6229,-111.9105],['KAPA','APA','Centennial','Denver',39.5701,-104.8493],['KASE','ASE','Aspen/Pitkin County','Aspen',39.2232,-106.8688],
  ['CYYZ','YYZ','Toronto Pearson','Toronto',43.6777,-79.6248],['CYVR','YVR','Vancouver Intl','Vancouver',49.1967,-123.1815],['CYUL','YUL','Montréal–Trudeau','Montreal',45.4706,-73.7408],['CYYC','YYC','Calgary Intl','Calgary',51.1215,-114.0076],
  ['MMMX','MEX','Mexico City Intl','Mexico City',19.4361,-99.0719],['MMUN','CUN','Cancún Intl','Cancún',21.0365,-86.8771],['MPTO','PTY','Tocumen Intl','Panama City',9.0714,-79.3835],['SKBO','BOG','El Dorado Intl','Bogotá',4.7016,-74.1469],
  ['SBGR','GRU','São Paulo–Guarulhos','São Paulo',-23.4356,-46.4731],['SCEL','SCL','Arturo Merino Benítez','Santiago',-33.393,-70.7858],['SAEZ','EZE','Ministro Pistarini','Buenos Aires',-34.8222,-58.5358],['SPJC','LIM','Jorge Chávez','Lima',-12.0219,-77.1143],
  ['EGLL','LHR','Heathrow','London',51.47,-0.4543],['EGKK','LGW','Gatwick','London',51.1537,-0.1821],['LFPG','CDG','Charles de Gaulle','Paris',49.0097,2.5479],['LFPO','ORY','Orly','Paris',48.7262,2.3652],
  ['EHAM','AMS','Schiphol','Amsterdam',52.3105,4.7683],['EDDF','FRA','Frankfurt','Frankfurt',50.0379,8.5622],['EDDM','MUC','Munich','Munich',48.3537,11.775],['LEMD','MAD','Madrid–Barajas','Madrid',40.4983,-3.5676],
  ['LEBL','BCN','Barcelona–El Prat','Barcelona',41.2974,2.0833],['LIRF','FCO','Fiumicino','Rome',41.8003,12.2389],['LSZH','ZRH','Zürich','Zurich',47.4582,8.5555],['LOWW','VIE','Vienna Intl','Vienna',48.1103,16.5697],
  ['EKCH','CPH','Copenhagen','Copenhagen',55.618,12.656],['ESSA','ARN','Stockholm Arlanda','Stockholm',59.6498,17.9238],['ENGM','OSL','Oslo Gardermoen','Oslo',60.1976,11.1004],['EFHK','HEL','Helsinki-Vantaa','Helsinki',60.3172,24.9633],
  ['EIDW','DUB','Dublin','Dublin',53.4264,-6.2499],['LPPT','LIS','Lisbon','Lisbon',38.7742,-9.1342],['LTFM','IST','Istanbul','Istanbul',41.2753,28.7519],['LGAV','ATH','Athens Intl','Athens',37.9364,23.9445],
  ['EPWA','WAW','Warsaw Chopin','Warsaw',52.1657,20.9671],['LKPR','PRG','Václav Havel','Prague',50.1008,14.26],['EBBR','BRU','Brussels','Brussels',50.9014,4.4844],['LSGG','GVA','Geneva','Geneva',46.2381,6.109],
  ['OMDB','DXB','Dubai Intl','Dubai',25.2532,55.3657],['OTHH','DOH','Hamad Intl','Doha',25.2731,51.6081],['OMAA','AUH','Zayed Intl','Abu Dhabi',24.433,54.6511],['OERK','RUH','King Khalid Intl','Riyadh',24.9576,46.6988],
  ['LLBG','TLV','Ben Gurion','Tel Aviv',32.0055,34.8854],['HECA','CAI','Cairo Intl','Cairo',30.1219,31.4056],['HAAB','ADD','Bole Intl','Addis Ababa',8.9779,38.7993],['FAOR','JNB','O. R. Tambo','Johannesburg',-26.1392,28.246],
  ['HKJK','NBO','Jomo Kenyatta','Nairobi',-1.3192,36.9278],['GMMN','CMN','Mohammed V','Casablanca',33.3675,-7.5898],['VIDP','DEL','Indira Gandhi Intl','Delhi',28.5562,77.1],['VABB','BOM','Chhatrapati Shivaji','Mumbai',19.0896,72.8656],
  ['WSSS','SIN','Changi','Singapore',1.3644,103.9915],['VHHH','HKG','Hong Kong Intl','Hong Kong',22.308,113.9185],['RJTT','HND','Haneda','Tokyo',35.5494,139.7798],['RJAA','NRT','Narita','Tokyo',35.772,140.3929],
  ['RKSI','ICN','Incheon','Seoul',37.4602,126.4407],['ZBAA','PEK','Beijing Capital','Beijing',40.0799,116.6031],['ZSPD','PVG','Shanghai Pudong','Shanghai',31.1443,121.8083],['ZGGG','CAN','Guangzhou Baiyun','Guangzhou',23.3924,113.2988],
  ['RCTP','TPE','Taoyuan','Taipei',25.0797,121.2342],['VTBS','BKK','Suvarnabhumi','Bangkok',13.69,100.7501],['WMKK','KUL','Kuala Lumpur Intl','Kuala Lumpur',2.7456,101.7072],['WIII','CGK','Soekarno–Hatta','Jakarta',-6.1256,106.6559],
  ['RPLL','MNL','Ninoy Aquino','Manila',14.5086,121.0198],['YSSY','SYD','Sydney Kingsford Smith','Sydney',-33.9399,151.1753],['YMML','MEL','Melbourne','Melbourne',-37.669,144.841],['NZAA','AKL','Auckland','Auckland',-37.0082,174.785],
];
const TYPE_LEN = { A318: 31.4, A319: 33.8, A19N: 33.8, A321: 44.5, A21N: 44.5, B736: 31.2, B737: 33.6, B37M: 35.6, B738: 39.5, B38M: 39.5, B739: 42.1, B39M: 42.2, B3XM: 43.8, B752: 47.3, B753: 54.4, B712: 37.8, MD11: 61.6, B762: 48.5, B764: 61.4, A333: 63.7, A339: 63.7, A338: 58.8, A346: 75.4, A35K: 73.8, B788: 56.7, B789: 62.8, B78X: 68.3, B77W: 73.9, B77L: 63.7, B779: 76.7, CRJ2: 26.8, CRJ7: 32.5, CRJX: 39.1, E170: 29.9, E75L: 31.7, E75S: 31.7, E195: 38.7, E295: 41.5, E145: 29.9, BCS1: 35.0, AT72: 27.2, AT76: 27.2, AT75: 27.2, AT45: 22.7, DH8D: 32.8, C172: 8.3, C208: 11.5, SR22: 7.9, PC12: 14.4, CL35: 20.9, CL60: 20.9, GLF6: 30.4, GL7T: 33.8, GLEX: 30.3, GLF5: 29.4, FA7X: 23.4, C68A: 18.9, C700: 20.4, E55P: 15.6, C56X: 15.8, PC24: 16.9 };
// IATA → ICAO airline designators (for ACARS flight numbers like "UA1234")
const IATA2ICAO = { UA: 'UAL', DL: 'DAL', AA: 'AAL', WN: 'SWA', B6: 'JBU', AS: 'ASA', NK: 'NKS', F9: 'FFT', HA: 'HAL', OO: 'SKW', MQ: 'ENY', YX: 'RPA', AC: 'ACA', WS: 'WJA', BA: 'BAW', VS: 'VIR', AF: 'AFR', KL: 'KLM', LH: 'DLH', LX: 'SWR', OS: 'AUA', SK: 'SAS', AY: 'FIN', IB: 'IBE', VY: 'VLG', AZ: 'ITY', TP: 'TAP', EI: 'EIN', FR: 'RYR', U2: 'EZY', W6: 'WZZ', TK: 'THY', PC: 'PGT', EK: 'UAE', QR: 'QTR', EY: 'ETD', SV: 'SVA', LY: 'ELY', SQ: 'SIA', CX: 'CPA', JL: 'JAL', NH: 'ANA', KE: 'KAL', OZ: 'AAR', MU: 'CES', CZ: 'CSN', CA: 'CCA', BR: 'EVA', CI: 'CAL', QF: 'QFA', NZ: 'ANZ', VA: 'VOZ', AV: 'AVA', LA: 'LAN', G3: 'GLO', AD: 'AZU', CM: 'CMP', AM: 'AMX', ET: 'ETH', KQ: 'KQA', SA: 'SAA', MS: 'MSR', AT: 'RAM', AI: 'AIC', '6E': 'IGO', FX: 'FDX', '5X': 'UPS', '5Y': 'GTI', G4: 'AAY', MX: 'MXY' };
// Livery refinements for the busiest ~40 operators: engine-cowl and winglet colours, cheatlines, tail-wraps and the
// style of the fuselage lettering (generic system fonts styled to resemble each scheme; no logo artwork is copied).
const LIVERY_FIX = {
  UAL: { belly: '#0a2a66', beltY: -0.08, cheat: '#2f7fe0', cheatY: -0.08, cheatW: 0.018, eng: '#0a2a66', wl: '#0a2a66', font: { f: 'sans', w: 600, ls: 9 } },
  DAL: { belly: '#0b2a5b', beltY: -0.18, eng: '#0b2a5b', wl: '#0b2a5b', font: { f: 'wide', w: 700, ls: 10 } },
  AAL: { eng: '#b9bec4', wl: '#0a3d91', font: { f: 'sans', w: 700, ls: 0 }, title: 'American' },
  SWA: { eng: '#304cb2', wl: '#304cb2', belly: '#c4161c', beltY: -0.62, cheat: '#fdb913', cheatY: -0.58, cheatW: 0.035, font: { f: 'sans', w: 800, ls: 0 } },
  JBU: { eng: '#0033a0', wl: '#0033a0', font: { f: 'rounded', w: 700, ls: 0 } },
  ASA: { eng: '#01426a', wl: '#01426a', cheat: null, font: { f: 'serif', w: 700, i: true, ls: 0 } },
  NKS: { eng: '#ffd200', wl: '#ffd200', tc: '#111111', font: { f: 'rounded', w: 800, ls: -1 } },
  FFT: { eng: '#1b5e20', wl: '#1b5e20', belly: '#f5f6f8', font: { f: 'sans', w: 800, ls: 1 } },
  HAL: { eng: '#4b1e6e', wl: '#7b2b83', font: { f: 'serif', w: 600, i: true, ls: 0 } },
  SKW: { font: { f: 'sans', w: 700, ls: 1 } },
  ENY: { eng: '#b9bec4', wl: '#0a3d91', font: { f: 'sans', w: 700, ls: 0 } },
  ACA: { wl: '#111111', font: { f: 'sans', w: 700, ls: 8 } },
  WJA: { eng: '#00205b', wl: '#00a6ce', wrap: '#00205b', font: { f: 'sans', w: 800, ls: 3 } },
  BAW: { cheat: '#c8102e', cheatY: -0.24, cheatW: 0.022, wl: '#1b2f6e', font: { f: 'sans', w: 600, ls: 5 } },
  VIR: { tc: '#a01a4a', wl: '#d4214f', font: { f: 'serif', w: 700, i: true, ls: 0 } },
  AFR: { eng: '#f6f7f9', wl: '#002157', font: { f: 'wide', w: 700, ls: 3 } },
  KLM: { cheat: '#003082', cheatY: -0.25, cheatW: 0.02, wl: '#00a1de', font: { f: 'sans', w: 800, ls: 4 } },
  DLH: { wl: '#05164d', font: { f: 'serif', w: 600, ls: 0 } },
  SWR: { eng: '#f6f7f9', wl: '#e2001a', font: { f: 'sans', w: 800, ls: 4 } },
  AUA: { eng: '#c8102e', wl: '#c8102e', font: { f: 'sans', w: 700, ls: 0 } },
  SAS: { body: '#e3e7ec', belly: '#e3e7ec', eng: '#000f9f', wl: '#000f9f', tc: '#000f9f', font: { f: 'wide', w: 800, ls: 6 } },
  FIN: { eng: '#f6f7f9', wl: '#0b1560', font: { f: 'sans', w: 700, ls: 5 } },
  IBE: { eng: '#d7192d', wl: '#ffc700', font: { f: 'sans', w: 800, ls: 2 } },
  TAP: { eng: '#f6f7f9', wl: '#e30613', font: { f: 'wide', w: 800, ls: 4 } },
  EIN: { eng: '#00866b', wl: '#00866b', font: { f: 'rounded', w: 600, ls: 0 }, title: 'aer lingus' },
  RYR: { wl: '#073590', font: { f: 'sans', w: 800, ls: 2 } },
  EZY: { belly: '#f6f7f9', wl: '#ff6600', nose: null, font: { f: 'rounded', w: 800, ls: -1 } },
  WZZ: { belly: '#c6007e', beltY: -0.62, eng: '#2a1a6e', wl: '#c6007e', font: { f: 'rounded', w: 800, ls: 0 }, title: 'wizz' },
  THY: { wl: '#c8102e', font: { f: 'sans', w: 700, ls: 3 } },
  UAE: { eng: '#f6f7f9', wl: '#d71a21', font: { f: 'serif', w: 600, ls: 1 } },
  QTR: { body: '#eef0f2', belly: '#c7ccd1', beltY: -0.42, wl: '#5c0632', font: { f: 'wide', w: 700, ls: 8 } },
  ETD: { eng: '#8a6d3b', wl: '#b5945a', font: { f: 'wide', w: 600, ls: 6 } },
  SIA: { eng: '#1d2a64', wl: '#1d2a64', cheatY: -0.2, cheatW: 0.02, cheat2: '#fcb130', font: { f: 'serif', w: 600, ls: 3 } },
  CPA: { cheat: '#005d63', cheatY: -0.3, cheatW: 0.018, wl: '#005d63', font: { f: 'sans', w: 700, ls: 4 } },
  JAL: { eng: '#f6f7f9', wl: '#cc0000', font: { f: 'sans', w: 700, ls: 6 } },
  ANA: { eng: '#13448f', wl: '#13448f', cheatY: -0.22, cheatW: 0.03, cheat2: '#13448f', font: { f: 'sans', w: 800, ls: 4 } },
  KAL: { eng: '#c8102e', wl: '#a8d4e8', font: { f: 'sans', w: 700, ls: 4 } },
  CES: { eng: '#1a3b8c', wl: '#c8102e', font: { f: 'sans', w: 700, ls: 3 } },
  CSN: { eng: '#2b74b8', wl: '#2b74b8', cheat: '#2b74b8', cheatY: -0.28, cheatW: 0.02, font: { f: 'sans', w: 700, ls: 3 } },
  CCA: { eng: '#f6f7f9', wl: '#c8102e', cheat: '#1a3b8c', cheatY: -0.3, cheatW: 0.012, font: { f: 'sans', w: 700, ls: 3 } },
  EVA: { eng: '#2f5d50', wl: '#2f5d50', cheatY: -0.3, cheatW: 0.022, font: { f: 'wide', w: 700, ls: 6 } },
  QFA: { eng: '#c9ccd1', wl: '#e0001b', tc: '#111111', font: { f: 'sans', w: 800, ls: 5 } },
  AVA: { body: '#da291c', belly: '#da291c', eng: '#da291c', wl: '#da291c', tc: '#ffffff', font: { f: 'rounded', w: 700, ls: 0 } },
  LAN: { cheat: '#e8114b', cheatY: -0.35, cheatW: 0.02, wl: '#1b0088', font: { f: 'sans', w: 800, ls: 4 } },
  AMX: { body: '#0b2343', top: '#0b2343', belly: '#c9ced4', beltY: -0.4, tc: '#e9ecef', wl: '#0b2343', font: { f: 'wide', w: 600, ls: 6 } },
  AIC: { belly: '#7a1630', beltY: -0.3, cheat: '#c99700', cheatY: -0.3, cheatW: 0.016, eng: '#7a1630', wl: '#c8102e', font: { f: 'sans', w: 700, ls: 6 } },
  IGO: { eng: '#001b94', wl: '#001b94', font: { f: 'rounded', w: 700, ls: 0 } },
  FDX: { wl: '#4d148c', font: { f: 'wide', w: 800, ls: -1 } },
  UPS: { wl: '#351c15', font: { f: 'sans', w: 800, ls: 2 } },
  RPA: { font: { f: 'sans', w: 700, ls: 2 } },
};
for (const [k, f] of Object.entries(LIVERY_FIX)) if (LIVERIES[k]) { for (const [a, b] of Object.entries(f)) { if (b === null) delete LIVERIES[k][a]; else LIVERIES[k][a] = b; } }
// Real airline logos/wordmarks (private, personal-use build at the owner's request; sources in logos/SOURCES.md).
// t: fuselage title [file, crop [x0,y0,x1,y1] as fractions, tint]; f: tail {file, crop, tint, x, y, s (box on the 256px fin canvas), bg};
// e: engine-cowl mark (only where the real scheme carries one).
const LOGO_SPEC = {
  UAL: { t: ['UAL_0', [0, 0, 0.8, 1]], f: { file: 'UAL_0', crop: [0.82, 0, 1, 1], tint: '#ffffff', s: 150 } },
  DAL: { t: ['DAL_1', [0.21, 0, 1, 1]], f: { file: 'DAL_0', s: 190, y: 118, bg: '#0b2a5b' } },
  AAL: { t: ['AAL_1'] },
  SWA: { t: ['SWA_0', [0, 0, 0.86, 1], '#ffffff'] },
  JBU: { t: ['JBU_0'] }, ASA: { t: ['ASA_0'] }, NKS: { t: ['NKS_0'] }, FFT: { t: ['FFT_0', [0, 0, 1, 0.66]] },
  HAL: { t: ['HAL_1', [0, 0, 1, 0.7]], f: { file: 'HAL_0', crop: [0.28, 0, 0.72, 0.6], s: 190, y: 125 } },
  SKW: { t: ['SKW_0'] },
  ACA: { t: ['ACA_0', [0, 0, 0.86, 1]], f: { file: 'ACA_0', crop: [0.87, 0, 1, 1], s: 150 } },
  WJA: { t: ['WJA_0', [0, 0, 0.8, 1]], f: { file: 'WJA_0', crop: [0.8, 0, 1, 1], tint: '#ffffff', s: 140 } },
  BAW: { t: ['BAW_1'] },
  VIR: { t: ['VIR_0'], f: { file: 'VIR_0', crop: [0.77, 0, 1, 1], tint: '#ffffff', s: 160 } },
  AFR: { t: ['AFR_0', [0, 0, 0.86, 1]] },
  KLM: { t: ['KLM_0', null, '#ffffff'], f: { file: 'KLM_0', tint: '#ffffff', s: 150 } },
  DLH: { t: ['DLH_0', [0.19, 0, 1, 1]], f: { file: 'DLH_1', tint: '#ffffff', s: 160 } },
  SWR: { t: ['SWR_0', [0.3, 0, 1, 1]] },
  AUA: { t: ['AUA_0'] },
  SAS: { t: ['SAS_0'], f: { file: 'SAS_0', tint: '#ffffff', s: 150 } },
  FIN: { t: ['FIN_0'], f: { file: 'FIN_1', tint: '#ffffff', s: 170 } },
  IBE: { t: ['IBE_1', [0, 0, 0.78, 1]] },
  TAP: { t: ['TAP_0'], f: { file: 'TAP_0', crop: [0, 0, 1, 0.68], s: 170, bg: '#f6f7f9' } },
  EIN: { t: ['EIN_0'], f: { file: 'EIN_0', crop: [0.82, 0, 1, 1], tint: '#ffffff', s: 140 } },
  RYR: { t: ['RYR_1'] },
  EZY: { t: ['EZY_0'], f: { file: 'EZY_0', tint: '#ffffff', s: 190 }, e: { file: 'EZY_0', tint: '#ffffff' } },
  WZZ: { t: ['WZZ_0'], f: { file: 'WZZ_0', tint: '#ffffff', s: 160 } },
  THY: { t: ['THY_0'], f: { file: 'THY_0', crop: [0, 0, 0.14, 1], s: 140 } },
  UAE: { t: ['UAE_0'] },
  QTR: { t: ['QTR_0'] },
  ETD: { t: ['ETD_0'] },
  SIA: { t: ['SIA_1'] },
  CPA: { t: ['CPA_0', [0.11, 0, 1, 1]], f: { file: 'CPA_0', crop: [0, 0, 0.11, 1], tint: '#ffffff', s: 160 } },
  JAL: { t: ['JAL_0', [0.2, 0, 1, 1]], f: { file: 'JAL_0', crop: [0, 0, 0.19, 1], s: 175, bg: '#f6f7f9' } },
  ANA: { t: ['ANA_0'], f: { file: 'ANA_0', tint: '#ffffff', s: 160 } },
  KAL: { t: ['KAL_0', [0.12, 0, 1, 1]], f: { file: 'KAL_0', crop: [0, 0, 0.12, 1], s: 160 } },
  QFA: { t: ['QFA_1'], f: { file: 'QFA_0', crop: [0, 0, 0.2, 1], tint: '#ffffff', s: 170 } },
  LAN: { t: ['LAN_0'], f: { file: 'LAN_0', crop: [0, 0, 0.18, 1], s: 150 } },
  AVA: { t: ['AVA_0', null, '#ffffff'], f: { file: 'AVA_0', tint: '#ffffff', s: 170 } },
  AMX: { t: ['AMX_1', null, '#e9ecef'], f: { file: 'AMX_0', crop: [0, 0, 0.15, 1], tint: '#ffffff', s: 160 } },
  AIC: { t: ['AIC_0', [0, 0, 0.8, 1]], f: { file: 'AIC_0', crop: [0.8, 0, 1, 1], s: 170 } },
  IGO: { t: ['IGO_0'] },
  FDX: { t: ['FDX_0', [0, 0, 1, 0.7]], f: { file: 'FDX_0', tint: '#ffffff', s: 180 } },
  UPS: { t: ['UPS_1'], f: { file: 'UPS_1', s: 150 } },
  CES: { t: ['CES_0', [0.24, 0, 1, 1]], f: { file: 'CES_0', crop: [0, 0, 0.23, 1], s: 150, bg: '#f6f7f9' } },
  CSN: { t: ['CSN_0', [0.17, 0, 1, 1]], f: { file: 'CSN_0', crop: [0, 0, 0.17, 1], s: 150 } },
  CCA: { t: ['CCA_0', [0.3, 0, 1, 1]], f: { file: 'CCA_0', crop: [0, 0, 0.29, 1], s: 160, bg: '#f6f7f9' } },
  EVA: { t: ['EVA_0', [0, 0, 0.72, 1]], f: { file: 'EVA_0', crop: [0.72, 0, 1, 1], s: 150 } },
  AAY: { t: ['AAY_0'] },
};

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
