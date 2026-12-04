'use strict';
const {escapeHtml:e,money,tone,calculatePlayerStats,calculateSettlements,fetchData,deleteGame,settleBalance} = Tracker;
const error = document.querySelector('#error');
let pendingBalances = [], settling = false;
function renderSettlements(data) {
  const plan = calculateSettlements(data.players,data.games,data.settlements);
  const name = id => e(data.players.find(p=>p.id===id)?.name || 'Unknown player');
  pendingBalances = plan.balances.filter(b=>b.amount!==0).sort((a,b)=>Math.abs(b.amount)-Math.abs(a.amount) || a.playerId.localeCompare(b.playerId));
  document.querySelector('#settlement-balances').innerHTML = [['pay','To pay',plan.toPay,'negative'],['receive','To receive',plan.toReceive,'positive']].map(([direction,label,total,color])=>{
    const people = pendingBalances.filter(b=>direction==='pay' ? b.amount<0 : b.amount>0);
    return `<section class="balance-section" aria-labelledby="balance-${direction}-title"><div class="balance-heading"><h3 id="balance-${direction}-title">${label}</h3><strong id="settlement-${direction}-total" class="${color}">${money(total)}</strong></div>${people.length ? `<ul class="settlement-list">${people.map(b=>`<li class="settlement-balance"><div class="balance-person"><strong>${name(b.playerId)}</strong><span class="balance-amount ${color}">${money(Math.abs(b.amount))}</span></div><button type="button" data-settle="${e(b.playerId)}" aria-label="Settle ${name(b.playerId)}: ${e(money(Math.abs(b.amount)))} to ${direction}">Settle</button></li>`).join('')}</ul>` : '<p class="hint">Everyone is settled.</p>'}</section>`;
  }).join('');
  const history = [...(data.settlements || [])].reverse().flatMap(s=>s.playerId !== undefined ? [s] : [{...s,playerId:s.fromPlayerId,amount:-s.amount},{...s,playerId:s.toPlayerId,amount:s.amount}]);
  document.querySelector('#settlement-history').hidden = !history.length;
  document.querySelector('#settlement-count').textContent = `(${history.length})`;
  document.querySelector('#settlement-records').innerHTML = history.map(p=>`<li class="settlement-record"><strong>${name(p.playerId)}</strong><span>${p.amount<0 ? 'Paid' : 'Received'} ${money(Math.abs(p.amount))} · Settled</span><time class="hint" datetime="${e(p.createdAt)}">${e(new Date(p.createdAt).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'}))}</time></li>`).join('');
}
function settlementsUnavailable() {
  pendingBalances = [];
  document.querySelector('#settlement-balances').textContent = 'Balances unavailable. Reload after resolving the error.';
  document.querySelector('#settlement-history').hidden = true;
}
async function render() {
  try {
    const data = await fetchData(); error.textContent = '';
    renderSettlements(data);
    const games = [...data.games].sort((a,b)=>String(b.date).localeCompare(String(a.date)) || String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
    const players = data.players.map(p=>({...p,...calculatePlayerStats(p.id,games)})).sort((a,b)=>b.netProfit-a.netProfit || a.name.localeCompare(b.name));
    const pool = games.reduce((sum,g)=>sum+g.results.reduce((s,r)=>s+(r.invested || 0),0),0);
    document.querySelector('#summary').innerHTML = [['Games logged',games.length],['Players',players.length],['Total buy-ins tracked',money(pool)]].map(([label,value])=>`<div class="summary-card"><span class="muted">${label}</span><div class="value">${value}</div></div>`).join('');
    document.querySelector('#players').innerHTML = players.length ? players.map((p,i)=>`<article class="player-card"><div class="player-top"><span class="rank">#${i+1}</span><h3>${e(p.name)}</h3></div><div class="big-number ${tone(p.netProfit)}">${money(p.netProfit,true)}</div><span class="hint">Net profit / loss</span><dl class="stats">${[['Games played',p.gamesPlayed],['Win rate',p.winRate.toFixed(1)+'%'],['Wins',p.wins],['Losses',p.losses],['Break-even',p.breakEven],['Average / game',money(p.averageProfit,true)],['Total won',money(p.totalWon)],['Total lost',money(p.totalLost)],['Biggest win',money(p.biggestWin)],['Biggest win (% of buy-in)',p.biggestWinPercent == null ? '—' : p.biggestWinPercent.toLocaleString('en-IN',{maximumFractionDigits:2})+'%'],['Biggest loss',money(p.biggestLoss)]].map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl></article>`).join('') : '<div class="empty"><h3>A fresh table</h3>Log your first game to start the leaderboard.</div>';
    document.querySelector('#history').innerHTML = games.length ? games.map(g=>{
      const legacy = g.buyIn == null;
      return `<details class="history-item"><summary><strong>${e(g.name || 'Game')}</strong><span class="game-meta">${e(g.date || 'Date unknown')} · ${g.results.length} players · ${legacy ? 'Legacy game · Buy-in and chips not recorded' : `${money(g.buyIn)} buy-in · ${money(g.results.reduce((s,r)=>s+r.invested,0))} pool`}</span></summary><div class="history-content"><div class="table-wrap"><table><thead><tr><th>Player</th><th>Buy-ins</th><th>Invested</th><th>Final chips</th><th>Final value</th><th>Profit / loss</th></tr></thead><tbody>${g.results.map(r=>`<tr><td>${e(data.players.find(p=>p.id===r.playerId)?.name || 'Unknown player')}</td><td>${e(r.buyIns ?? '—')}</td><td>${r.invested == null ? '—' : money(r.invested)}</td><td>${e(r.finalChips ?? '—')}</td><td>${r.finalValue == null ? '—' : money(r.finalValue)}</td><td class="${tone(r.profit ?? r.amount)}">${money(r.profit ?? r.amount,true)}</td></tr>`).join('')}</tbody></table></div><div class="history-actions"><button class="danger" data-delete="${e(g.id)}">Delete game</button></div></div></details>`;
    }).join('') : '<div class="empty"><h3>No games yet</h3>Your game history will appear here after your first save.</div>';
  } catch(err) { error.textContent = err.message; document.querySelector('#players').textContent = 'Standings unavailable. Reload after resolving the error.'; settlementsUnavailable(); }
}
document.querySelector('#settlement-balances').addEventListener('click',async event=>{
  const button = event.target.closest('[data-settle]'); if (!button || settling) return;
  const balance = pendingBalances.find(b=>b.playerId===button.dataset.settle); if (!balance) return;
  const settlementError = document.querySelector('#settlement-error'), status = document.querySelector('#settlement-status');
  settlementError.textContent = ''; status.textContent = ''; settling = true;
  document.querySelectorAll('[data-settle]').forEach(b=>b.disabled=true); button.textContent = 'Settling…';
  try {
    await settleBalance(balance);
    status.textContent = `${money(Math.abs(balance.amount))} marked settled.`;
  } catch(err) { settlementError.textContent = err.message; }
  try { renderSettlements(await fetchData()); }
  catch(err) { settlementError.textContent = err.message; settlementsUnavailable(); }
  finally { settling = false; }
});
document.querySelector('#history').addEventListener('click',async event=>{
  const button = event.target.closest('[data-delete]'); if (!button) return;
  if (!button.dataset.confirm) { button.dataset.confirm = 'true'; button.textContent = 'Confirm deletion'; const cancel = document.createElement('button'); cancel.textContent = 'Cancel'; cancel.onclick = ()=>{delete button.dataset.confirm;button.textContent='Delete game';cancel.remove();}; button.after(cancel); return; }
  button.disabled = true;
  try { await deleteGame(button.dataset.delete); await render(); } catch(err) { error.textContent = err.message;button.disabled=false; }
});
window.addEventListener('pageshow',render);
