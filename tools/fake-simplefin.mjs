// A fake SimpleFIN Bridge for the tests and the local test server, so nothing ever touches her
// real banks. Answers the claim (POST .../claim/<token>) with an access address, and
// GET .../accounts with sample accounts like hers. `state` lets a test change the answer.
export const SAMPLE_TOKEN = btoa('https://beta-bridge.simplefin.org/simplefin/claim/demo-token');
export const ACCESS = 'https://user:secret@beta-bridge.simplefin.org/simplefin';
export function fakeSimplefin({ now = () => Date.now(), savings = false } = {}) {
  const state = { claimed: new Set(), status: 200, seen: [], errlist: [], accounts: null };
  const sec = (daysAgo) => Math.floor((now() - daysAgo * 86400000) / 1000);
  const sample = () => [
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
  ];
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
