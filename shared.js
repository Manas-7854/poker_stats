(function (root) {
  'use strict';
  const EPSILON = 0.005;
  const key = name => name.trim().toLocaleLowerCase('en-IN');
  const findPlayer = (players, name) => players.find(p => key(p.name) === key(name));
  const generateId = prefix => `${prefix}_${globalThis.crypto.randomUUID()}`;
  const escapeHtml = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money = (value, signed = false) => `${signed && value > EPSILON ? '+' : ''}${new Intl.NumberFormat('en-IN', {style:'currency', currency:'INR', minimumFractionDigits:0, maximumFractionDigits:2}).format(Math.abs(value) < EPSILON ? 0 : value)}`;
  const tone = n => n > EPSILON ? 'positive' : n < -EPSILON ? 'negative' : 'neutral';
  function calculateGame(buyIn, rows) {
    if (!Number.isFinite(buyIn) || buyIn <= 0) throw Error('Enter a base buy-in greater than zero.');
    if (rows.length < 2) throw Error('Add at least two players.');
    for (const r of rows) {
      if (!Number.isFinite(r.buyIns) || r.buyIns < 0.5 || !Number.isInteger(r.buyIns * 2)) throw Error('Buy-ins must be at least 0.5, in steps of 0.5.');
      if (r.finalChips === '' || !Number.isFinite(r.finalChips) || r.finalChips < 0) throw Error('Enter a final chip count of zero or more for every player.');
    }
    const totalPool = rows.reduce((s,r) => s + buyIn * r.buyIns, 0);
    const totalChips = rows.reduce((s,r) => s + r.finalChips, 0);
    if (totalChips <= 0) throw Error('Total final chips must be greater than zero.');
    const chipValue = totalPool / totalChips;
    const results = rows.map(r => ({...r, invested:r.buyIns * buyIn, finalValue:r.finalChips * chipValue, profit:r.finalChips * chipValue - r.buyIns * buyIn}));
    if (![totalPool,totalChips,chipValue,...results.flatMap(r => [r.invested,r.finalValue,r.profit])].every(Number.isFinite) || Math.abs(results.reduce((s,r)=>s+r.profit,0)) > 0.01) throw Error('These totals cannot be balanced. Check the amounts and chip counts.');
    return {totalPool,totalChips,chipValue,results};
  }
  function calculatePlayerStats(id, games) {
    const s = {netProfit:0,gamesPlayed:0,wins:0,losses:0,breakEven:0,totalWon:0,totalLost:0,biggestWin:0,biggestLoss:0,biggestWinPercent:null};
    for (const game of games) {
      const entries = game.results.filter(r => r.playerId === id);
      if (!entries.length) continue;
      const n = entries.reduce((sum,r)=>sum + Number(r.profit ?? r.amount),0);
      // Older amount-only games have no investment, so their return is unknown.
      if (entries.every(r => Number.isFinite(r.invested) && r.invested > 0)) {
        const invested = entries.reduce((sum,r) => sum + r.invested,0);
        const winPercent = n > EPSILON ? n / invested * 100 : 0;
        s.biggestWinPercent = Math.max(s.biggestWinPercent ?? 0,winPercent);
      }
      s.gamesPlayed++; s.netProfit += n;
      if (n > EPSILON) { s.wins++; s.totalWon += n; s.biggestWin = Math.max(s.biggestWin,n); }
      else if (n < -EPSILON) { s.losses++; s.totalLost -= n; s.biggestLoss = Math.max(s.biggestLoss,-n); }
      else s.breakEven++;
    }
    return {...s,winRate:s.gamesPlayed ? s.wins/s.gamesPlayed*100 : 0,averageProfit:s.gamesPlayed ? s.netProfit/s.gamesPlayed : 0};
  }
  function calculateSettlements(players, games, settlements = []) {
    const balances = players.map(p => {
      const exact = calculatePlayerStats(p.id,games).netProfit * 100;
      return {playerId:p.id,exact,paise:Math.floor(exact)};
    });
    // Distribute fractional paise together so rounding preserves the table's total.
    const remainder = Math.round(balances.reduce((sum,b)=>sum+b.exact,0)) - balances.reduce((sum,b)=>sum+b.paise,0);
    [...balances].sort((a,b)=>(b.exact-b.paise)-(a.exact-a.paise) || a.playerId.localeCompare(b.playerId)).slice(0,remainder).forEach(b=>b.paise++);
    const byId = new Map(balances.map(b=>[b.playerId,b]));
    for (const settlement of settlements) {
      if (settlement.playerId !== undefined) byId.get(settlement.playerId).paise -= Math.round(settlement.amount * 100);
      else {
        byId.get(settlement.fromPlayerId).paise += Math.round(settlement.amount * 100);
        byId.get(settlement.toPlayerId).paise -= Math.round(settlement.amount * 100);
      }
    }
    return {balances:balances.map(b=>({playerId:b.playerId,amount:b.paise/100})),toPay:balances.reduce((sum,b)=>sum+Math.max(0,-b.paise),0)/100,toReceive:balances.reduce((sum,b)=>sum+Math.max(0,b.paise),0)/100};
  }
  async function request(url, options) {
    const response = await fetch(url, options);
    const data = await response.json();
    if (!response.ok) throw Error(data.error || 'Request failed. Please try again.');
    return data;
  }
  const api = {EPSILON,key,findPlayer,generateId,escapeHtml,money,tone,calculateGame,calculatePlayerStats,calculateSettlements,fetchData:()=>request('/api/data'),saveGame:game=>request('/api/games',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(game)}),deleteGame:id=>request(`/api/games/${encodeURIComponent(id)}`,{method:'DELETE'}),settleBalance:balance=>request('/api/settlements',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(balance)})};
  if (typeof module !== 'undefined') module.exports = api; else root.Tracker = api;
})(globalThis);
