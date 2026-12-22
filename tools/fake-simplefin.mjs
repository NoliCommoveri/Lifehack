// A fake SimpleFIN Bridge for the tests and the local test server, so nothing ever touches her
// real banks. Answers the claim (POST .../claim/<token>) with an access address, and
// GET .../accounts with sample accounts like hers. `state` lets a test change the answer.
export const SAMPLE_TOKEN = btoa('https://beta-bridge.simplefin.org/simplefin/claim/demo-token');
export const ACCESS = 'https://user:secret@beta-bridge.simplefin.org/simplefin';
// FAKE_BANK=proto: the clickable prototype's sample banks (public/prototype/proto.js BANKS), so
// the app and the prototype can be compared with the same data. Each: days ago, amount (a card's
// charges are positive there, its payments negative), description, pending.
const PROTO_BANKS = [
  { id: 'wf', name: 'Wells Fargo checking', kind: 'bank', bal: 1307.39, posted: 1427.39, tx: [[0, -120, 'Online transfer to Truist', true], [0, -42.17, 'Kroger'], [1, -41.12, 'City of Chatt Wtr Web Pmt'], [1, -70, 'Comcast'], [1, -60, 'AT&T'], [1, -100, 'ATM withdrawal 1234 Main St'], [2, -45, 'Check 1041'], [3, 800, 'Direct deposit'], [3, 200, 'Transfer from Ally savings'], [4, -23.5, 'Shell'], [20, -120, 'Online transfer to Truist']] },
  { id: 'ch', name: 'Chime', kind: 'bank', bal: 545.08, posted: 145.08, stale: 4, tx: [[0, 400, 'Direct deposit', true], [4, -9.99, 'Netflix']] },
  { id: 'tr', name: 'Truist savings', kind: 'bank', bal: 610, tx: [[20, 120, 'Transfer from Wells Fargo']] },
  { id: 'al', name: 'Ally savings', kind: 'bank', bal: 250, tx: [[3, -200, 'Transfer to Wells Fargo checking'], [6, 0.21, 'Interest']] },
  { id: 'rs', name: 'Regions savings', kind: 'bank', bal: 0, tx: [] },
  { id: 'ws', name: 'Wells Fargo savings', kind: 'bank', bal: 0, tx: [] },
  { id: 'ft', name: 'Fifth Third checking', kind: 'bank', bal: 0, tx: [] },
  { id: 'pn', name: 'PNC checking', kind: 'bank', bal: 0, tx: [] },
  { id: 'dc', name: 'Discover ••4417', kind: 'card', bal: 1210.4, posted: 1147, tx: [[0, 63.4, 'Publix', true], [2, -35, 'Payment, thank you'], [2, 18.75, 'Cracker Barrel']] },
  { id: 'co', name: 'Capital One ••0932', kind: 'card', bal: 480.15, tx: [[1, 18.22, 'Walgreens']] },
  { id: 'ax', name: 'American Express ••1008', kind: 'card', bal: 912.6, tx: [[2, 54.1, 'Amazon']] },
  { id: 'ci', name: 'Citi ••7721', kind: 'card', bal: 1317.03, tx: [[5, 12.49, 'Spotify']] },
  { id: 'ko', name: "Kohl's ••2210", kind: 'card', bal: 0, tx: [] },
  { id: 'tg', name: 'Target ••5531', kind: 'card', bal: 0, tx: [] },
];
function protoAccounts(sec) {
  return PROTO_BANKS.map((a) => {
    const card = a.kind === 'card', last4 = (/(\d{4})$/.exec(a.name) || [])[1];
    const name = last4 ? `${a.name.replace(/\s*••\d{4}$/, '')} (${last4})` : a.name;
    const amt = (v) => (card ? -v : v);
    return { id: 'ACT-' + a.id, name, conn_id: 'CON-' + a.id, currency: 'USD', balance: String(card ? -(a.posted ?? a.bal) : a.posted ?? a.bal),
      ...(a.posted != null && !card ? { 'available-balance': String(a.bal) } : {}), 'balance-date': sec(a.stale || 0),
      transactions: a.tx.map(([ago, v, d, pending], k) => ({ id: `${a.id}-${k}`, posted: pending ? 0 : sec(ago), ...(pending ? { transacted_at: sec(ago), pending: true } : {}), amount: String(amt(v)), description: d })) };
  });
}
export function fakeSimplefin({ now = () => Date.now(), savings = false, proto = false } = {}) {
  const state = { claimed: new Set(), status: 200, seen: [], errlist: [], accounts: null };
  const sec = (daysAgo) => Math.floor((now() - daysAgo * 86400000) / 1000);
  const sample = () => (proto ? protoAccounts(sec) : [
    { id: 'ACT-wf1', name: 'Everyday Checking (1234)', conn_id: 'CON-wf', currency: 'USD', balance: '1385.22', 'available-balance': '1385.22', 'balance-date': sec(0),
      transactions: [
        { id: 't1', posted: sec(0), amount: '-42.17', description: 'KROGER #123 OOLTEWAH TN' },
        { id: 't2', posted: sec(1), amount: '-70.00', description: 'COMCAST CABLE COMM 800-COMCAST' },
        { id: 't3', posted: sec(3), amount: '800.00', description: 'ACME CORP PAYROLL PPD ID: 1234567' },
        { id: 't4', posted: sec(2), amount: '-35.00', description: 'DISCOVER E-PAYMENT 4417' },
        // FAKE_BANK=savings: second tithe moved to savings (session 3b), and money moved in from savings on payday.
        ...(savings ? [{ id: 't9', posted: sec(1), amount: '-80.00', description: 'ONLINE TRANSFER TO CHIME SAVINGS' }, { id: 't10', posted: sec(3), amount: '300.00', description: 'ONLINE TRANSFER FROM CHIME SAVINGS' }] : []),
      ] },
    { id: 'ACT-ch1', name: 'Checking', conn_id: 'CON-ch', currency: 'USD', balance: '145.08', 'balance-date': sec(4),
      transactions: [{ id: 't5', posted: 0, transacted_at: sec(0), amount: '400.00', description: 'DIRECT DEP ACME', pending: true }] },
    { id: 'ACT-dc1', name: 'Discover it Card (4417)', conn_id: 'CON-dc', currency: 'USD', balance: '-1210.40', 'balance-date': sec(0),
      transactions: [{ id: 't6', posted: sec(0), amount: '-63.40', description: 'PUBLIX #1234 OOLTEWAH TN' }, { id: 't7', posted: sec(2), amount: '35.00', description: 'INTERNET PAYMENT - THANK YOU' }] },
    // FAKE_BANK=savings: a savings account too, to pick as her second tithe account.
    ...(savings ? [{ id: 'ACT-ch2', name: 'Savings Account (4002)', conn_id: 'CON-ch', currency: 'USD', balance: '1067.25', 'balance-date': sec(0),
      transactions: [{ id: 't8', posted: sec(5), amount: '176.00', description: 'Transfer From Checking Account' }, { id: 't11', posted: sec(1), amount: '80.00', description: 'Transfer From Wells Fargo' }] }] : []),
  ]);
  const fn = async (url, init = {}) => {
    const u = new URL(String(url));
    state.seen.push({ method: init.method || 'GET', url: u.href, auth: init.headers?.Authorization || null });
    if (/\/claim\//.test(u.pathname) && init.method === 'POST') {
      if (state.claimed.has(u.pathname)) return new Response('Forbidden', { status: 403 });
      state.claimed.add(u.pathname);
      return new Response(ACCESS, { status: 200 });
    }
    if (u.pathname.endsWith('/accounts')) {
      if (init.headers?.Authorization !== 'Basic ' + btoa('user:secret')) return new Response('Forbidden', { status: 403 });
      if (state.status !== 200) return new Response('No', { status: state.status });
      if (proto) return new Response(JSON.stringify({ errlist: state.errlist, connections: PROTO_BANKS.map((a) => ({ conn_id: 'CON-' + a.id, name: a.name.replace(/\s*••\d{4}$/, '').split(' ')[0], org_id: a.id, sfin_url: 'https://x' })), accounts: state.accounts || sample() }), { headers: { 'content-type': 'application/json' } });
      return new Response(JSON.stringify({ errlist: state.errlist, connections: [
        { conn_id: 'CON-wf', name: 'Wells Fargo', org_id: 'wf', sfin_url: 'https://x' },
        { conn_id: 'CON-ch', name: 'Chime', org_id: 'ch', sfin_url: 'https://x' },
        { conn_id: 'CON-dc', name: 'Discover', org_id: 'dc', sfin_url: 'https://x' },
      ], accounts: state.accounts || sample() }), { headers: { 'content-type': 'application/json' } });
    }
    return new Response('Not found', { status: 404 });
  };
  return { fn, state };
}
