// @ts-nocheck











































// @ts-nocheck
function measureFrom(){const d=process.env.ARENA_MEASUREMENT_START_UTC;return process.env.VERCEL_ENV==="production"&&/^\d{4}-\d{2}-\d{2}$/.test(d||"")&&new Date(Date.parse(d+"T00:00:00Z")||0).toISOString().slice(0,10)===d?d:"";}
const measureExpiry=day=>Date.parse(day+"T00:00:00Z")/1000+40*86400;
const funnel=(day,mode)=>"arena:measure:v1:daily:"+day+":"+mode;
const cohort=day=>"arena:measure:v1:cohort:"+day;
function measuredSubject(uid,day){const start=measureFrom(),secret=process.env.PI_API_KEY;return !start||!secret||day<start?"":require("crypto").createHmac("sha256",secret).update(JSON.stringify(["daily-v1",day,uid])).digest("hex");}
function config() {
    const url = process.env.ARENA_KV_KV_REST_API_URL || process.env.ARENA_KV_REDIS_URL || process.env.ARENA_KV_REST_URL || process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
    const token = process.env.ARENA_KV_KV_REST_API_TOKEN || process.env.ARENA_KV_REST_TOKEN || process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
    if (!url || !token)
        return null;
    return { url: url.replace(/\/$/, ""), token };
}
function isStoreConfigured() { return Boolean(config()); }
async function command(parts) {
    const cfg = config();
    if (!cfg)
        throw new Error("Persistent store is not configured");
    const response = await fetch(cfg.url, { method: "POST", headers: { Authorization: `Bearer ${cfg.token}`, "Content-Type": "application/json" }, body: JSON.stringify(parts), cache: "no-store" });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload?.error)
        throw new Error(payload?.error || "Store request failed");
    return payload?.result;
}
const premiumKey = (uid) => `arena:premium:${uid}`;
const paymentKey = (paymentId) => `arena:payment:${paymentId}`;
const gameStateKey = (uid) => `arena:game:${uid}`;
const dailyKey = (uid, day) => `arena:daily:${day}:${uid}`;
const dailyLockKey = (uid, day) => `arena:daily-lock:${day}:${uid}`;
const replayCreditsKey = (uid) => `arena:daily-replay-credits:${uid}`;
const replayFulfilledKey = (paymentId) => `arena:daily-replay-fulfilled:${paymentId}`;
const profileKey = (uid) => `arena:profile:${uid}`;
const classicBestKey = (uid, week) => `arena:classic-best:${week}:${uid}`;
const classicCompletionKey = (uid, week, level) => `arena:classic-complete:${week}:${level}:${uid}`;
const classicLeaderboardKey = (week) => `arena:classic-leaderboard:${week}`;
const dailyAttemptsKey = (uid, day) => `arena:daily-attempts:${day}:${uid}`;
const dailyBestKey = (uid, day) => `arena:daily-best:${day}:${uid}`;
const dailyLeaderboardKey = (day) => `arena:daily-leaderboard:${day}`;
const dailyStreakKey = (uid) => `arena:daily-streak:${uid}`;
const pvpMatchKey = (id) => `arena:pvp:match:${id}`;
const pvpUserKey = (uid) => `arena:pvp:user:${uid}`;
const pvpQueueKey = "arena:pvp:queue";
const pvpLockKey = "arena:pvp:matchmaking-lock";
const pvpMatchLockKey = (id) => `arena:pvp:lock:${id}`;
const metricsUniqueKey = (day) => `arena:metrics:unique:${day}`;
const metricsEventsKey = (day) => `arena:metrics:events:${day}`;
const metricsDedupeKey = (id) => `arena:metrics:dedupe:${id}`;
const metricsEventUsersKey = (day, event) => `arena:metrics:event-users:${day}:${event}`;
const metricsNewUsersKey = (day) => `arena:metrics:new-users:${day}`;
const metricsReturningUsersKey = (day) => `arena:metrics:returning-users:${day}`;
const metricsFirstSeenKey = (subject) => `arena:metrics:first-seen:${subject}`;
const metricsSeenKey = (day) => `arena:metrics:seen:${day}`;
const metricsTimingsKey = (day) => `arena:metrics:timings:${day}`;
async function hasPremium(uid) { if (!isStoreConfigured())
    return false; return (await command(["GET", premiumKey(uid)])) === "1"; }
async function claimPayment(uid, paymentId) { const key = paymentKey(paymentId), created = await command(["SET", key, uid, "NX"]); if (created === "OK")
    return true; const existing = await command(["GET", key]); if (existing !== uid)
    throw new Error("Payment already belongs to another user"); return false; }
async function grantPremium(uid, paymentId) { await claimPayment(uid, paymentId); await command(["SET", premiumKey(uid), "1"]); }
async function getGameState(uid) { if (!isStoreConfigured())
    return null; const raw = await command(["GET", gameStateKey(uid)]); if (!raw)
    return null; try {
    const p = JSON.parse(raw);
    return { level: Number(p.level) || 1, lives: Number.isFinite(Number(p.lives)) ? Number(p.lives) : 5, score: Number(p.score) || 0, board: p.board || null, updatedAt: p.updatedAt || null };
}
catch {
    return null;
} }
async function saveGameState(uid,state){return commitClassicProgress(uid,state,false);}

function matchedIndices(value) {
    if (Array.isArray(value))
        return value;
    if (value && typeof value === "object" && Object.keys(value).length === 0)
        return [];
    const error = new Error("Stored matched cards require review");
    error.statusCode = 503;
    throw error;
}
function normalizeDaily(state) { state.matched = matchedIndices(state.matched); return state; }
function normalizePvp(match) { for (const player of match.players)
    player.matched = matchedIndices(player.matched); return match; }
async function getDailyChallenge(uid, day) { const raw = await command(["GET", dailyKey(uid, day)]); if (raw === null || raw === undefined)
    return null; try {
    const state = JSON.parse(raw);
    if (!state || typeof state !== "object" || !Array.isArray(state.deck))
        throw new Error("Invalid Daily state");
    return normalizeDaily(state);
}
catch {
    const error = new Error("Stored Daily data requires review");
    error.statusCode = 503;
    throw error;
} }
async function saveDailyChallenge(uid, day, state) { await command(["SET", dailyKey(uid, day), JSON.stringify(state), "EX", 259200]); return state; }
async function acquireDailyLock(uid, day) { const id = `${Date.now()}:${Math.random().toString(36).slice(2)}`; const ok = await command(["SET", dailyLockKey(uid, day), id, "NX", "EX", 10]); if (ok !== "OK")
    throw new Error("Daily challenge request already in progress"); return id; }
async function releaseDailyLock(uid, day, id) { const script = 'if redis.call("GET", KEYS[1]) == ARGV[1] then return redis.call("DEL", KEYS[1]) else return 0 end'; await command(["EVAL", script, 1, dailyLockKey(uid, day), id]); }
async function flipDailyCard(uid, day, index, maxMoves, expected = null) {
    const script = `
local raw=redis.call("GET",KEYS[1])
if not raw then return cjson.encode({error="Start today's challenge first",code=409}) end
local daily=cjson.decode(raw)
if daily.status~="active" then return cjson.encode({daily=daily}) end
if ARGV[4]~="" then
  local expectedFirst=ARGV[5]
  local currentFirst=daily.firstIndex==cjson.null and "null" or tostring(daily.firstIndex)
  if tonumber(daily.moves)~=tonumber(ARGV[4]) or currentFirst~=expectedFirst then return cjson.encode({error="Daily state changed. Reload saved progress.",code=409}) end
end
if ARGV[6]~="" and (daily.attemptId or daily.startedAt)~=ARGV[6] then return cjson.encode({error="Daily attempt changed. Reload saved progress.",code=409}) end
local idx=tonumber(ARGV[1])
if not idx or idx<0 or idx>=#daily.deck then return cjson.encode({error="Invalid card",code=400}) end
for _,matchedIndex in ipairs(daily.matched) do if tonumber(matchedIndex)==idx then return cjson.encode({error="Card is already visible",code=409}) end end
if daily.firstIndex~=cjson.null and tonumber(daily.firstIndex)==idx then return cjson.encode({error="Card is already visible",code=409}) end
local value=daily.deck[idx+1]
local reveal={index=idx,value=value,pending=true}
if daily.firstIndex==cjson.null then
  daily.firstIndex=idx
else
  local firstIndex=tonumber(daily.firstIndex)
  local firstValue=daily.deck[firstIndex+1]
  local isMatch=firstValue==value
  daily.firstIndex=cjson.null
  daily.moves=(tonumber(daily.moves) or 0)+1
  if isMatch then
    table.insert(daily.matched,firstIndex)
    table.insert(daily.matched,idx)
    daily.score=(tonumber(daily.score) or 0)+math.max(20,120-daily.moves*4)
  end
  if #daily.matched==#daily.deck then
    daily.status="completed"
    daily.score=daily.score+math.max(0,(tonumber(ARGV[2])-daily.moves)*25)
    daily.completedAt=ARGV[3]
  elseif daily.moves>=tonumber(ARGV[2]) then
    daily.status="failed"
    daily.completedAt=ARGV[3]
  end
  reveal={index=idx,value=value,firstIndex=firstIndex,firstValue=firstValue,matched=isMatch,pending=false}
end
redis.call("SET",KEYS[1],cjson.encode(daily),"EX",259200)
if daily.status=="completed" and not daily.replay and ARGV[7]~="" and redis.pcall("SISMEMBER",KEYS[2],ARGV[7])==1 then
  if redis.pcall("SADD",KEYS[3],ARGV[7])==1 then redis.pcall("EXPIREAT",KEYS[3],ARGV[8]) end
end
return cjson.encode({daily=daily,reveal=reveal})`;
    const raw = await command(["EVAL", script, 3, dailyKey(uid, day), funnel(day,"starts"), funnel(day,"completions"), index, maxMoves, new Date().toISOString(), expected ? String(expected.moves) : "", expected ? String(expected.firstIndex) : "", expected?.attemptId || "", measuredSubject(uid,day), measureExpiry(day)]);
    const result = JSON.parse(raw);
    if (result?.error) {
        const error = new Error(result.error);
        error.statusCode = Number(result.code) || 409;
        throw error;
    }
    result.daily = normalizeDaily(result.daily);
    return result;
}
async function getReplayCredits(uid) { return Math.max(0, Number((await command(["GET", replayCreditsKey(uid)])) || 0)); }
async function grantReplayCredit(uid, paymentId) {
    const script = `
local owner=redis.call("GET",KEYS[1])
if owner and owner~=ARGV[1] then return redis.error_reply("Payment already belongs to another user") end
local fulfilled=redis.call("GET",KEYS[2])
if fulfilled and fulfilled~=ARGV[1] then return redis.error_reply("Replay fulfillment belongs to another user") end
local balance=redis.call("GET",KEYS[3])
if balance and (not tonumber(balance) or tonumber(balance)<0 or tonumber(balance)>=9007199254740991 or tonumber(balance)%1~=0) then return redis.error_reply("Replay balance requires review") end
redis.call("SET",KEYS[1],ARGV[1])
if not fulfilled then
  redis.call("SET",KEYS[2],ARGV[1])
  redis.call("INCR",KEYS[3])
end
return tonumber(redis.call("GET",KEYS[3]) or "0")`;
    return Number(await command(["EVAL", script, 3, paymentKey(paymentId), replayFulfilledKey(paymentId), replayCreditsKey(uid), uid]));
}
async function startDailyChallenge(uid, day, state, lockId) {
    const script = `
if redis.call("GET",KEYS[3])~=ARGV[2] then return redis.error_reply("Daily lock expired. Reload saved progress.") end
local current=redis.call("GET",KEYS[1])
if current then return current end
local attempts=redis.call("GET",KEYS[2])
if attempts and (not tonumber(attempts) or tonumber(attempts)<0 or tonumber(attempts)>=9007199254740991 or tonumber(attempts)%1~=0) then return redis.error_reply("Daily attempts require review") end
redis.call("SET",KEYS[1],ARGV[1],"EX",259200)
redis.call("INCR",KEYS[2])
redis.call("EXPIRE",KEYS[2],259200)
if ARGV[3]~="" then
  if redis.pcall("SADD",KEYS[4],ARGV[3])==1 then redis.pcall("EXPIREAT",KEYS[4],ARGV[4]) end
end
return ARGV[1]`;
    return JSON.parse(await command(["EVAL", script, 4, dailyKey(uid, day), dailyAttemptsKey(uid, day), dailyLockKey(uid, day), funnel(day,"starts"), JSON.stringify(state), lockId, state.replay?"":measuredSubject(uid,day), measureExpiry(day)]));
}
async function resetDailyChallenge(uid, day, state, lockId, expectedAttemptId = "") {
    const script = `
if redis.call("GET",KEYS[4])~=ARGV[2] then return redis.error_reply("Daily lock expired. Reload saved progress.") end
if ARGV[3]~="" then
  local raw=redis.call("GET",KEYS[2])
  if not raw then return redis.error_reply("Daily attempt changed. Reload saved progress.") end
  local old=cjson.decode(raw)
  if (old.attemptId or old.startedAt)~=ARGV[3] then return redis.error_reply("Daily attempt changed. Reload saved progress.") end
end
local credits=tonumber(redis.call("GET",KEYS[1]) or "0")
if not credits or credits<1 then return redis.error_reply("A Daily Replay Ticket is required") end
local attempts=redis.call("GET",KEYS[3])
if attempts and (not tonumber(attempts) or tonumber(attempts)<0 or tonumber(attempts)>=9007199254740991 or tonumber(attempts)%1~=0) then return redis.error_reply("Daily attempts require review") end
redis.call("DECR",KEYS[1])
redis.call("SET",KEYS[2],ARGV[1],"EX",259200)
redis.call("INCR",KEYS[3])
redis.call("EXPIRE",KEYS[3],259200)
return credits-1`;
    return Number(await command(["EVAL", script, 4, replayCreditsKey(uid), dailyKey(uid, day), dailyAttemptsKey(uid, day), dailyLockKey(uid, day), JSON.stringify(state), lockId, expectedAttemptId]));
}
async function consumeReplayCredit(uid) { const count = await getReplayCredits(uid); if (count < 1)
    throw new Error("A Daily Replay Ticket is required"); await command(["DECR", replayCreditsKey(uid)]); return count - 1; }
async function saveProfile(uid, username) { const value = JSON.stringify({ uid, username: typeof username === "string" ? username.slice(0, 64) : null }); await command(["SET", profileKey(uid), value]); }
function classicWeekStart(now=new Date()){const date=new Date(now),offset=(date.getUTCDay()+6)%7;date.setUTCDate(date.getUTCDate()-offset);return date.toISOString().slice(0,10);}
function maxClassicScore(levelReached){const completed=Math.max(0,Math.trunc(Number(levelReached)||1)-1);return (completed>=1?60:0)+Math.min(2,Math.max(0,completed-1))*770+Math.max(0,completed-3)*1150;}
const classicAwardKey=week=>`arena:classic-awards-v1:${week}`;
const classicBadgesKey=uid=>`arena:classic-badges-v1:${uid}`;
const classicAwardWeeksKey="arena:classic-award-weeks-v1";
async function closeClassicWeeks(currentWeek=classicWeekStart()){
  const weeks=await command(["SMEMBERS",classicAwardWeeksKey]);
  for(const week of weeks||[]){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(week)||week<CLASSIC_WEEKLY_EFFECTIVE||week>=currentWeek)continue;
    const script=`
if redis.call("EXISTS",KEYS[2])==1 then return 0 end
local rows=redis.call("ZREVRANGE",KEYS[1],0,-1,"WITHSCORES")
local winners={}; local previous=nil; local rank=0
for i=1,#rows,2 do
 local score=math.floor(tonumber(rows[i+1])/1000)
 if score~=previous then rank=(i+1)/2; previous=score end
 if rank>3 then break end
 if score>0 then
  local uid=rows[i]; local name="Pioneer"; local profile=redis.call("GET",ARGV[2]..uid)
  if profile then local ok,p=pcall(cjson.decode,profile); if not ok then return redis.error_reply("Winner profile requires review") end; name=p.username or name end
  local badge={week=ARGV[1],rank=rank,score=score,username=name,awardedAt=ARGV[4]}
  local kind=redis.call("TYPE",ARGV[3]..uid).ok
  if kind~="none" and kind~="hash" then return redis.error_reply("Badges require review") end
  table.insert(winners,{uid=uid,badge=badge})
 end
end
for _,winner in ipairs(winners) do redis.call("HSET",ARGV[3]..winner.uid,ARGV[1],cjson.encode(winner.badge)) end
redis.call("SET",KEYS[2],cjson.encode({week=ARGV[1],winners=winners,closedAt=ARGV[4]}))
return #winners`;
    await command(["EVAL",script,2,activeClassicLeaderboardKey(week),classicAwardKey(week),week,"arena:profile:","arena:classic-badges-v1:",new Date().toISOString()]);
  }
}
async function getClassicAwards(uid){
  const raw=await command(["HVALS",classicBadgesKey(uid)]);
  const badges=(raw||[]).map(x=>JSON.parse(x)).sort((a,b)=>b.week.localeCompare(a.week));
  const weeks=(await command(["SMEMBERS",classicAwardWeeksKey])||[]).filter(w=>w<classicWeekStart()).sort().reverse().slice(0,8);
  const hall=[];for(const week of weeks){const raw=await command(["GET",classicAwardKey(week)]);if(raw){const a=JSON.parse(raw);hall.push({week,winners:(Array.isArray(a.winners)?a.winners:[]).map(w=>({rank:w.badge.rank,score:w.badge.score,username:w.badge.username}))});}}
  return {badges,hall};
}
async function getClassicLeaderboard(uid,week=classicWeekStart()){
  if(week>=CLASSIC_WEEKLY_EFFECTIVE){
    const register=`if redis.call("EXISTS",KEYS[1])==1 then local ids=redis.call("ZRANGE",KEYS[1],0,-1); redis.call("PERSIST",KEYS[1]);for _,id in ipairs(ids) do redis.call("PERSIST",ARGV[2]..id) end;redis.call("SADD",KEYS[2],ARGV[1]) end;return 1`;
    await command(["EVAL",register,2,activeClassicLeaderboardKey(week),classicAwardWeeksKey,week,"arena:classic-weekly-v2:"+week+":"]);
  }
  await closeClassicWeeks();
  const script=`
local rows=redis.call("ZREVRANGE",KEYS[1],0,9,"WITHSCORES"); local entries={}
for i=1,#rows,2 do
 local score=math.floor(tonumber(rows[i+1])/1000)
 local rank=redis.call("ZCOUNT",KEYS[1],"("..tostring(score*1000+999),"+inf")+1
 table.insert(entries,{uid=rows[i],rank=rank})
end
local own=redis.call("ZSCORE",KEYS[1],ARGV[1]);local position=cjson.null
if own then position=redis.call("ZCOUNT",KEYS[1],"("..tostring(math.floor(tonumber(own)/1000)*1000+999),"+inf")+1 end
return cjson.encode({entries=entries,position=position})`;
  const result=JSON.parse(await command(["EVAL",script,1,activeClassicLeaderboardKey(week),uid]));
  const list=Array.isArray(result.entries)?result.entries:[],keys=[];
  for(const e of list)keys.push(profileKey(e.uid),activeClassicBestKey(e.uid,week));
  const prior=previousWeek(week);keys.push(classicAwardKey(prior));
  const values=await command(["MGET",...keys]);
  const priorAwards=values[list.length*2]?JSON.parse(values[list.length*2]):null;
  const winners=new Map((priorAwards?.winners||[]).map(w=>[w.uid,w.badge]));
  const leaders=list.map((e,index)=>{const profile=values?.[index*2]?JSON.parse(values[index*2]):null,best=values?.[index*2+1]?JSON.parse(values[index*2+1]):null;return{rank:e.rank,username:profile?.username||"Pioneer",score:best?.score||0,level:best?.level||1,previousWeekBadge:winners.has(e.uid)?{rank:winners.get(e.uid).rank,week:prior}:null};});
  const ownRaw=await command(["GET",activeClassicBestKey(uid,week)]),ownBest=ownRaw?JSON.parse(ownRaw):null;
  return{week,leaders,position:result.position,ownBest,...await getClassicAwards(uid)};
}
// New keys preserve historical rankings and prevent legacy lifetime totals entering new weeks.
const CLASSIC_WEEKLY_EFFECTIVE = "2026-10-12";
const activeClassicBestKey=(uid,week)=>week>=CLASSIC_WEEKLY_EFFECTIVE?`arena:classic-weekly-v2:${week}:${uid}`:classicBestKey(uid,week);
const activeClassicLeaderboardKey=week=>week>=CLASSIC_WEEKLY_EFFECTIVE?`arena:classic-weekly-board-v2:${week}`:classicLeaderboardKey(week);
const classicWeeklyPointsKey=(uid,week)=>`arena:classic-weekly-points-v2:${week}:${uid}`;
async function commitClassicProgress(uid,state,completed=false){
  const level=Number(state?.level),lives=Number(state?.lives),score=Number(state?.score);
  if(!Number.isSafeInteger(level)||level<1||level>=Number.MAX_SAFE_INTEGER||!Number.isInteger(lives)||lives<0||lives>999||!Number.isInteger(score)||score<0||score>1000000000){const e=new Error("Invalid Classic state");e.statusCode=400;throw e;}
  let board=null;
  if(state?.board!=null){
    const b=state.board,validSymbols=new Set(["⚔","🔥","🛡","🏹","👑","💎","⚡","🩸","🧠","🐉"]),allowed=level===1?[4]:level===2?[8,16]:level===3?[16]:[20];
    const counts=new Map(),matchedCounts=new Map();let open=0;
    if(b.level!==level||!Array.isArray(b.cards)||!allowed.includes(b.cards.length)||!Number.isInteger(b.combo)||b.combo<0||b.combo>b.cards.length/2)throw Object.assign(new Error("Invalid Classic board"),{statusCode:400});
    const cards=b.cards.map(c=>{if(!validSymbols.has(c?.value)||typeof c.matched!=="boolean"||typeof c.flipped!=="boolean"||c.matched&&!c.flipped)throw Object.assign(new Error("Invalid Classic board"),{statusCode:400});counts.set(c.value,(counts.get(c.value)||0)+1);if(c.matched)matchedCounts.set(c.value,(matchedCounts.get(c.value)||0)+1);if(c.flipped&&!c.matched)open++;return{value:c.value,matched:c.matched,flipped:c.flipped};});
    if([...counts.values()].some(n=>n!==2)||[...matchedCounts.values()].some(n=>n!==2)||open>1||cards.every(c=>c.matched))throw Object.assign(new Error("Invalid Classic board"),{statusCode:400});
    board={level,cards,combo:b.combo};
  }
  const now=new Date(),week=classicWeekStart(now);
  const script=`
if redis.call("EXISTS",KEYS[6])==1 then return redis.error_reply("Weekly period changed. Retry saved progress.") end
local raw=redis.call("GET",KEYS[1])
local old={level=1,lives=5,score=0}
if raw then local ok,value=pcall(cjson.decode,raw); if not ok or type(value)~="table" or not tonumber(value.score) or not tonumber(value.level) then return redis.error_reply("Stored Classic progress requires review") end; old=value end
local score=tonumber(ARGV[1]); local level=tonumber(ARGV[2]); local oldScore=tonumber(old.score); local oldLevel=tonumber(old.level)
local stale=score<oldScore
if stale then
 if ARGV[6]~="1" or level>oldLevel then return cjson.encode(old) end
 score=oldScore; level=oldLevel
end
local delta=score-oldScore
if level>oldLevel+1 then
 -- One-time catch-up for sessions rejected by the former level-100 cap.
 -- Keep ordinary progression strict; bound both completed-level count and score.
 local gap=level-oldLevel
 if oldLevel~=100 or delta<100*(gap-1) or delta>1150*(gap+1) then return redis.error_reply("Invalid Classic progression") end
end
if delta>tonumber(ARGV[5]) then return redis.error_reply("Classic score is outside the valid range") end
local points=tonumber(redis.call("GET",KEYS[2]) or "0")
if not points or points<0 then return redis.error_reply("Weekly points require review") end
points=points+delta
local bestRaw=redis.call("GET",KEYS[3]); local best=nil
if bestRaw then local ok,value=pcall(cjson.decode,bestRaw); if not ok or type(value)~="table" then return redis.error_reply("Weekly ranking requires review") end; best=value end
local next={level=math.max(level,oldLevel),lives=tonumber(ARGV[3]),score=score,updatedAt=ARGV[4]}
if ARGV[9] and ARGV[9]~="null" then next.board=cjson.decode(ARGV[9]) end
if stale then next=old end
if score==oldScore and level<oldLevel then return cjson.encode(old) end
local boardType=redis.call("TYPE",KEYS[4]).ok
if boardType~="none" and boardType~="zset" then return redis.error_reply("Weekly ranking requires review") end
local publish=ARGV[6]=="1" or best~=nil
local encoded=cjson.encode(next)
redis.call("SET",KEYS[1],encoded)
redis.call("SET",KEYS[2],tostring(points),"EX",1209600)
if publish and points>0 then
 local entry={level=next.level,score=points,completedAt=ARGV[4],scoring="weekly-earned-v2"}
 redis.call("SET",KEYS[3],cjson.encode(entry))
 redis.call("ZADD",KEYS[4],points*1000+math.min(next.level,999),ARGV[7])
 redis.call("PERSIST",KEYS[4])
 redis.call("SADD",KEYS[5],ARGV[8])
end
return encoded`;
  return JSON.parse(await command(["EVAL",script,6,gameStateKey(uid),classicWeeklyPointsKey(uid,week),activeClassicBestKey(uid,week),activeClassicLeaderboardKey(week),classicAwardWeeksKey,classicAwardKey(week),score,level,lives,now.toISOString(),maxClassicScore(level+1),completed?"1":"0",uid,week,JSON.stringify(board)]));
}
async function recordClassicResult(uid,levelReached,scoreValue,lives=5){
  await commitClassicProgress(uid,{level:Number(levelReached),score:Number(scoreValue),lives:Number(lives)},true);
  return getClassicLeaderboard(uid);
}
async function recordDailyAttempt(uid, day) { const count = Number(await command(["INCR", dailyAttemptsKey(uid, day)])); if (count === 1)
    await command(["EXPIRE", dailyAttemptsKey(uid, day), 259200]); return count; }
async function getDailyBest(uid, day) { const raw = await command(["GET", dailyBestKey(uid, day)]); if (!raw)
    return null; try {
    return JSON.parse(raw);
}
catch {
    return null;
} }
function isBetterDailyResult(next, current) { return !current || next.moves < current.moves || (next.moves === current.moves && next.score > current.score); }
async function recordDailyResult(uid, day, result) {
    await recordWeeklyDailyResult(uid,day,result);
    const next = { moves: Math.max(0, Math.trunc(Number(result.moves) || 0)), score: Math.max(0, Math.trunc(Number(result.score) || 0)), completedAt: result.completedAt || new Date().toISOString() };
    const script = `
local raw=redis.call("GET",KEYS[1])
local next=cjson.decode(ARGV[1])
local best=next
if raw then
  local current=cjson.decode(raw)
  if current.moves<next.moves or (current.moves==next.moves and current.score>=next.score) then best=current end
end
local value=cjson.encode(best)
redis.call("SET",KEYS[1],value,"EX",259200)
redis.call("ZADD",KEYS[2],best.moves*1000000-best.score,ARGV[2])
redis.call("EXPIRE",KEYS[2],259200)
return value`;
    return JSON.parse(await command(["EVAL", script, 2, dailyBestKey(uid, day), dailyLeaderboardKey(day), JSON.stringify(next), uid]));
}
async function getDailyStreak(uid) { const raw = await command(["GET", dailyStreakKey(uid)]); if (!raw)
    return { count: 0, lastDay: null }; try {
    const value = JSON.parse(raw);
    return { count: Math.max(0, Number(value?.count) || 0), lastDay: typeof value?.lastDay === "string" ? value.lastDay : null };
}
catch {
    return { count: 0, lastDay: null };
} }
async function recordDailyCompletion(uid, day) { const previousDay = new Date(`${day}T00:00:00.000Z`); previousDay.setUTCDate(previousDay.getUTCDate() - 1); const yesterday = previousDay.toISOString().slice(0, 10); const script = 'local raw=redis.call("GET",KEYS[1]); local count=0; local last=nil; if raw then local ok,obj=pcall(cjson.decode,raw); if ok then count=tonumber(obj["count"]) or 0; last=obj["lastDay"] end end; if last and last>=ARGV[1] then return cjson.encode({count=count,lastDay=last}) end; if last==ARGV[2] then count=count+1 else count=1 end; local next=cjson.encode({count=count,lastDay=ARGV[1]}); redis.call("SET",KEYS[1],next,"EX",ARGV[3]); return next'; const raw = await command(["EVAL", script, 1, dailyStreakKey(uid), day, yesterday, 34560000]); try {
    return JSON.parse(raw);
}
catch {
    return { count: 1, lastDay: day };
} }
async function getDailyMeta(uid, day) { const [attempts, best, streak] = await Promise.all([command(["GET", dailyAttemptsKey(uid, day)]), getDailyBest(uid, day), getDailyStreak(uid)]); return { attempts: Math.max(0, Number(attempts) || 0), best, streak }; }
async function getDailyLeaderboard(uid, day) { const ids = await command(["ZRANGE", dailyLeaderboardKey(day), 0, 9]), list = Array.isArray(ids) ? ids : []; if (!list.length)
    return { leaders: [], position: null }; const keys = []; for (const id of list)
    keys.push(profileKey(id), dailyBestKey(id, day)); const values = await command(["MGET", ...keys]); const leaders = list.map((id, index) => { let profile = null, best = null; try {
    profile = values?.[index * 2] ? JSON.parse(values[index * 2]) : null;
}
catch { } try {
    best = values?.[index * 2 + 1] ? JSON.parse(values[index * 2 + 1]) : null;
}
catch { } return { rank: index + 1, username: profile?.username || "Pioneer", moves: best?.moves || 0, score: best?.score || 0 }; }); const ownRank = await command(["ZRANK", dailyLeaderboardKey(day), uid]); return { leaders, position: ownRank === null ? null : Number(ownRank) + 1 }; }
async function getPvpMatch(id) { if (!id)
    return null; const raw = await command(["GET", pvpMatchKey(id)]); if (!raw)
    return null; try {
    return normalizePvp(JSON.parse(raw));
}
catch {
    const error = new Error("Stored PvP data requires review");
    error.statusCode = 503;
    throw error;
} }
async function savePvpMatch(match) { await command(["SET", pvpMatchKey(match.id), JSON.stringify(match), "EX", 172800]); return match; }
async function getUserPvpMatch(uid) { const id = await command(["GET", pvpUserKey(uid)]); return id ? getPvpMatch(id) : null; }
async function setUserPvpMatch(uid, id) { await command(["SET", pvpUserKey(uid), id, "EX", 172800]); }
async function clearUserPvpMatch(uid) { await command(["DEL", pvpUserKey(uid)]); }
async function getPvpQueue() { const raw = await command(["GET", pvpQueueKey]); if (!raw)
    return null; try {
    return JSON.parse(raw);
}
catch {
    return null;
} }
async function setPvpQueue(value) { await command(["SET", pvpQueueKey, JSON.stringify(value), "EX", 3600]); }
async function clearPvpQueue(id) { const script = 'local v=redis.call("GET",KEYS[1]); if not v then return 0 end; local ok,obj=pcall(cjson.decode,v); if ok and obj["matchId"]==ARGV[1] then return redis.call("DEL",KEYS[1]) end; return 0'; await command(["EVAL", script, 1, pvpQueueKey, id]); }
async function acquirePvpLock() { const id = `${Date.now()}:${Math.random().toString(36).slice(2)}`, ok = await command(["SET", pvpLockKey, id, "NX", "EX", 10]); if (ok !== "OK")
    throw new Error("Matchmaking is busy. Retry shortly."); return id; }
async function releasePvpLock(id) { const script = 'if redis.call("GET",KEYS[1]) == ARGV[1] then return redis.call("DEL",KEYS[1]) else return 0 end'; await command(["EVAL", script, 1, pvpLockKey, id]); }
async function acquirePvpMatchLock(matchId) { const id = `${Date.now()}:${Math.random().toString(36).slice(2)}`, ok = await command(["SET", pvpMatchLockKey(matchId), id, "NX", "EX", 10]); if (ok !== "OK")
    throw new Error("PvP move already in progress"); return id; }
async function releasePvpMatchLock(matchId, id) { const script = 'if redis.call("GET",KEYS[1]) == ARGV[1] then return redis.call("DEL",KEYS[1]) else return 0 end'; await command(["EVAL", script, 1, pvpMatchLockKey(matchId), id]); }
async function flipPvpCard(uid, index, maxMoves) {
    const script = `
local matchId=redis.call("GET",KEYS[1])
if not matchId then return cjson.encode({error="Start a PvP match first",code=409}) end
local matchKey=ARGV[1]..matchId
local raw=redis.call("GET",matchKey)
if not raw then return cjson.encode({error="PvP match not found",code=404}) end
local match=cjson.decode(raw)
if match.status=="waiting" then return cjson.encode({error="Waiting for an opponent or choose Arena Bot",code=409}) end
local player=nil
for _,candidate in ipairs(match.players) do if candidate.uid==ARGV[2] then player=candidate break end end
if not player then return cjson.encode({error="PvP player not found",code=404}) end
if player.status~="active" then return cjson.encode({match=match}) end
local idx=tonumber(ARGV[3])
if not idx or idx<0 or idx>=#match.deck then return cjson.encode({error="Invalid card",code=400}) end
for _,matchedIndex in ipairs(player.matched) do if tonumber(matchedIndex)==idx then return cjson.encode({error="Card is already visible",code=409}) end end
if player.firstIndex~=cjson.null and tonumber(player.firstIndex)==idx then return cjson.encode({error="Card is already visible",code=409}) end
local value=match.deck[idx+1]
local reveal={index=idx,value=value,pending=true}
if player.firstIndex==cjson.null then
  player.firstIndex=idx
else
  local firstIndex=tonumber(player.firstIndex)
  local firstValue=match.deck[firstIndex+1]
  local isMatch=firstValue==value
  player.firstIndex=cjson.null
  player.moves=(tonumber(player.moves) or 0)+1
  if isMatch then
    table.insert(player.matched,firstIndex)
    table.insert(player.matched,idx)
    player.score=(tonumber(player.score) or 0)+math.max(20,120-player.moves*4)
  end
  if #player.matched==#match.deck then
    player.status="completed"
    player.score=player.score+math.max(0,(tonumber(ARGV[4])-player.moves)*25)
  elseif player.moves>=tonumber(ARGV[4]) then player.status="failed" end
  if #match.players==2 and match.players[1].status~="active" and match.players[2].status~="active" then match.status="completed" end
  reveal={index=idx,value=value,firstIndex=firstIndex,firstValue=firstValue,matched=isMatch,pending=false}
end
redis.call("SET",matchKey,cjson.encode(match),"EX",172800)
return cjson.encode({match=match,reveal=reveal})`;
    const raw = await command(["EVAL", script, 1, pvpUserKey(uid), "arena:pvp:match:", uid, index, maxMoves]);
    const result = JSON.parse(raw);
    if (result?.error) {
        const error = new Error(result.error);
        error.statusCode = Number(result.code) || 409;
        throw error;
    }
    result.match = normalizePvp(result.match);
    return result;
}
async function markPaymentPending(uid, paymentId) { await claimPayment(uid, paymentId); }
// BEGIN MINIMAL ATTENDANCE
async function recordMetric(day,subject,event,dedupeId='',value=0){
  if(event!=='login'||!subject||!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
  const prefix="arena:metrics:";
  const script=`
local count=redis.call('HINCRBY',KEYS[1],'login',1)
if count==1 then redis.call('EXPIRE',KEYS[1],ARGV[3]) end
if redis.call('SADD',KEYS[2],ARGV[1])==1 then
 redis.call('EXPIRE',KEYS[2],ARGV[3])
 local first=redis.call('GET',KEYS[4])
 if not first then
  redis.call('SET',KEYS[4],ARGV[2],'EX',ARGV[3])
  if ARGV[5]~='' and ARGV[2]>ARGV[5] and redis.pcall('SADD',KEYS[6],ARGV[1])==1 then redis.pcall('EXPIREAT',KEYS[6],ARGV[6]) end
 elseif first<ARGV[2] then redis.call('HINCRBY',KEYS[3],'returning',1); redis.call('EXPIRE',KEYS[4],ARGV[3]) end
 redis.call('SET',KEYS[5],ARGV[2],'NX','EX',ARGV[3])
 redis.call('HSETNX',KEYS[3],'startedAt',ARGV[4]); redis.call('EXPIRE',KEYS[3],ARGV[3])
end
return 1`;
  return Number(await command(['EVAL',script,6,prefix+'events:'+day,prefix+'login-users-v1:'+day,prefix+'login-summary-v1:'+day,prefix+"first-seen:"+subject,prefix+'login-tracking-start-v1',cohort(day),subject,day,34560000,new Date().toISOString(),measureFrom(),measureExpiry(day)]))===1;
}
// END MINIMAL ATTENDANCE
// BEGIN MINIMAL REPORT
async function getMetricsReport(days){
  const count=Math.max(1,Math.min(90,Math.trunc(Number(days)||30))),prefix="arena:metrics:",labels=[],keys=[];
  for(let offset=0;offset<count;offset++){const day=new Date(Date.now()-offset*86400000).toISOString().slice(0,10);labels.push(day);keys.push(prefix+'events:'+day,prefix+'login-users-v1:'+day,prefix+'login-summary-v1:'+day,prefix+'unique:'+day,prefix+'returning-users:'+day)}
  keys.push(prefix+'login-tracking-start-v1');
  const script=`local out={};local start=redis.call('GET',KEYS[#KEYS]);for i=1,#KEYS-1,5 do local users=redis.call('SCARD',KEYS[i+1]);local modern=users>0;local returning=cjson.null;if modern then returning=tonumber(redis.call('HGET',KEYS[i+2],'returning') or '0') else returning=redis.call('SCARD',KEYS[i+4]) end;table.insert(out,{users=modern and users or redis.call('PFCOUNT',KEYS[i+3]),logins=tonumber(redis.call('HGET',KEYS[i],'login') or '0'),returning=returning,modern=modern,transition=(start==ARGV[(i+4)/5]),startedAt=redis.call('HGET',KEYS[i+2],'startedAt') or cjson.null}) end;return cjson.encode(out)`;
  const raw=JSON.parse(await command(['EVAL',script,keys.length,...keys,...labels]));
  return labels.map((day,i)=>{const r=raw[i]||{};return {day,uniqueUsers:Number(r.users)||0,returningUsers:r.returning===null?null:Number(r.returning)||0,events:{login:Number(r.logins)||0},tracking:r.modern?'login-only':'legacy-activity',trackingStartedAt:r.startedAt||null,transitionDay:day==="2026-10-20",dataPartial:day==='2026-10-20'}});
}
// END MINIMAL REPORT

// Isolate short-lived PvP observations from attendance and gameplay.
export async function getMeasurementReport(days){
 const start=measureFrom(),today=new Date().toISOString().slice(0,10);
 if(!start||start>today)return {enabled:false,rows:[]};
 const shift=(d,i)=>new Date(Date.parse(d+"T00:00:00Z")+i*86400000).toISOString().slice(0,10);
 const labels=Array.from({length:Math.max(1,Math.min(30,Math.trunc(Number(days)||30)))},(_,i)=>shift(today,-i)).filter(d=>d>=start);
 const login=day=>"arena:metrics:login-users-v1:"+day;
 const keys=labels.flatMap(d=>[funnel(d,"starts"),funnel(d,"completions"),cohort(d),login(d),login(shift(d,1)),login(shift(d,7))]);
 const script=`local out={}
for i=1,#KEYS,6 do
 local function retained(key)
  if redis.call('SCARD',key)==0 then return cjson.null end
  if redis.call('SCARD',KEYS[i+2])>5000 then return cjson.null end
  return #redis.call('SINTER',KEYS[i+2],key)
 end
 local gate=ARGV[(i+5)/6]
 local d1=cjson.null;local d7=cjson.null
 if gate=='1' or gate=='7' then d1=retained(KEYS[i+4]) end
 if gate=='7' then d7=retained(KEYS[i+5]) end
 table.insert(out,{starts=redis.call('SCARD',KEYS[i]),completed=redis.call('SCARD',KEYS[i+1]),eligible=redis.call('SCARD',KEYS[i+2]),own=redis.call('SCARD',KEYS[i+3]),d1=d1,d7=d7})
end
return cjson.encode(out)`;
 const gates=labels.map(d=>d<=start?"0":shift(d,7)<today?"7":shift(d,1)<today?"1":"0");
 const rows=JSON.parse(await command(["EVAL",script,keys.length,...keys,...gates]));
 return {enabled:true,start,rows:labels.map((day,i)=>{const r=rows[i],observed=r.own>0||r.starts>0;
  return {day,coverage:!observed?"unavailable":day===start||day===today?"partial":"observed",
   starts:observed?r.starts:null,completions:observed?r.completed:null,
   d1:r.d1===null||r.own===0?null:{eligible:r.eligible,returned:r.d1},
   d7:r.d7===null||r.own===0?null:{eligible:r.eligible,returned:r.d7}}})};
}
const pvpOpenPrefix = 'arena:metrics:pvp-open-v1:';
export async function recordPvpOpen(day, subject, observedAt) {
  const script = `
local added=redis.call('SADD',KEYS[1],ARGV[1])
redis.call('EXPIREAT',KEYS[1],ARGV[2])
local first=redis.call('GET',KEYS[2])
if not first or ARGV[3]<first then redis.call('SET',KEYS[2],ARGV[3]) end
return added`;
  const expires = Date.parse(day+'T00:00:00Z') / 1000 + 35 * 86400;
  await command(['EVAL',script,2,pvpOpenPrefix+day,pvpOpenPrefix+'started-at',subject,expires,observedAt]);
}
export async function getPvpOpenReport(days) {
  const count = Math.max(1,Math.min(30,Math.trunc(Number(days)||30)));
  const now=Date.now();
  const labels=Array.from({length:count},(_,i)=>new Date(now-i*86400000).toISOString().slice(0,10));
  const keys=[pvpOpenPrefix+'started-at',...labels.map(day=>pvpOpenPrefix+day)];
  const script=`
local first=redis.call('GET',KEYS[1])
local out={}
if first then for i=2,#KEYS do out[i-1]=redis.call('SCARD',KEYS[i]) end end
return cjson.encode({startedAt=first or cjson.null,counts=out})`;
  const report=JSON.parse(await command(['EVAL',script,keys.length,...keys]));
  const firstDay=report.startedAt?.slice(0,10);
  return {startedAt:report.startedAt, rows:firstDay ? labels.flatMap((day,i)=>day<firstDay?[]:[{day,users:report.counts[i],partial:day===firstDay||i===0}]) : []};
}
// Weekly cosmetic progression. No prize payments or attendance ticket grants.



function previousWeek(week){const d=new Date(week+'T00:00:00Z');d.setUTCDate(d.getUTCDate()-7);return d.toISOString().slice(0,10);}
async function recordLoginReward(){return {count:0,ticketsEarned:0,awarded:false};}
async function getLoginReward(){return {count:0,ticketsEarned:0,awarded:false};}
const dailyWeeklyKey=week=>'arena:daily-weekly-cosmetic-v1:'+week;
const dailyWeeklyAwardsKey=week=>'arena:daily-weekly-cosmetic-awards-v1:'+week;
const dailyWeeklyWeeks='arena:daily-weekly-cosmetic-weeks-v1';
const weeklyAggregateKey=week=>dailyWeeklyKey(week)+':users';
const weeklyBoardKey=week=>dailyWeeklyKey(week)+':board';
async function recordWeeklyDailyResult(uid,day,result){
 if(result?.status!=='completed'||result.replay||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isInteger(result.moves)||result.moves<6||result.moves>18||!Number.isInteger(result.score)||result.score<0||result.score>1000||!Number.isFinite(Date.parse(result.completedAt)))return;
 const week=classicWeekStart(day+'T00:00:00Z');if(week!==classicWeekStart())return;
 const entry={day,moves:result.moves,score:result.score,completedAt:new Date(result.completedAt).toISOString()};
 const script=`
if redis.call('EXISTS',KEYS[3])==1 then return 0 end
local field=ARGV[1]..':'..ARGV[2]
if redis.call('HEXISTS',KEYS[1],field)==1 then return 0 end
local old=redis.call('HGET',KEYS[4],ARGV[1]);local row={uid=ARGV[1],days=0,moves=0,score=0}
if old then row=cjson.decode(old) end
row.days=row.days+1;row.moves=row.moves+tonumber(ARGV[5]);row.score=row.score+tonumber(ARGV[6])
if row.member then redis.call('ZREM',KEYS[5],row.member) end
row.completedMs=math.max(row.completedMs or 0,tonumber(ARGV[7]));row.member=string.format('%013.0f',9999999999999-row.completedMs)..':'..ARGV[1]
if row.days>=2 then redis.call('SADD',KEYS[6],'ocean') end
if row.days>=3 then redis.call('SADD',KEYS[6],'aurora') end
if row.days>=4 then redis.call('SADD',KEYS[6],'obsidian') end
if row.days>=5 then redis.call('SADD',KEYS[6],'storm') end
if row.days>=6 then redis.call('SADD',KEYS[6],'jade') end
if row.days>=7 then redis.call('SADD',KEYS[6],'supernova') end
redis.call('HSET',KEYS[1],field,ARGV[3]);redis.call('HSET',KEYS[4],ARGV[1],cjson.encode(row))
redis.call('ZADD',KEYS[5],row.days*1000000000000-row.moves*100000000+row.score*1000,row.member)
redis.call('EXPIRE',KEYS[1],7776000);redis.call('EXPIRE',KEYS[4],7776000);redis.call('EXPIRE',KEYS[5],7776000);redis.call('SADD',KEYS[2],ARGV[4]);return 1`;
 await command(['EVAL',script,6,dailyWeeklyKey(week),dailyWeeklyWeeks,dailyWeeklyAwardsKey(week),weeklyAggregateKey(week),weeklyBoardKey(week),'arena:daily-cosmetics-v1:'+uid,uid,day,JSON.stringify(entry),week,result.moves,result.score,Date.parse(entry.completedAt)]);
}
async function dailyWeeklyRows(week,limit=10){
 const script=`local members=redis.call('ZREVRANGE',KEYS[1],0,tonumber(ARGV[1])-1);local rows={};for i,member in ipairs(members) do local uid=string.sub(member,15);local raw=redis.call('HGET',KEYS[2],uid);if raw then local row=cjson.decode(raw);row.rank=i;row.member=nil;table.insert(rows,row) end end;return cjson.encode(rows)`;
 const rows=JSON.parse(await command(['EVAL',script,2,weeklyBoardKey(week),weeklyAggregateKey(week),limit]));return Array.isArray(rows)?rows:[];
}
async function getDailyWeeklyLeaderboard(uid){
 const week=classicWeekStart(),previous=previousWeek(week);
 // Freeze completed weeks once. Snapshots are a simulated allocation, never a payout.
 const weeks=await command(['SMEMBERS',dailyWeeklyWeeks]);
 for(const ended of weeks||[]){if(ended>=week)continue;if(await command(['EXISTS',dailyWeeklyAwardsKey(ended)]))continue;const rows=await dailyWeeklyRows(ended,3),winners=rows.slice(0,3).map((r,i)=>({...r,medal:i+1}));await command(['SET',dailyWeeklyAwardsKey(ended),JSON.stringify({week:ended,winners,cosmetic:true}),'NX']);}
 const rows=await dailyWeeklyRows(week),top=rows.slice(0,10),profileKeys=top.map(r=>profileKey(r.uid)),profiles=profileKeys.length?await command(['MGET',...profileKeys]):[];
 const leaders=top.map((r,i)=>({rank:r.rank,username:profiles[i]?JSON.parse(profiles[i]).username||'Pioneer':'Pioneer',days:r.days,moves:r.moves,score:r.score,medal:i<3?i+1:null}));
 const past=await command(['GET',dailyWeeklyAwardsKey(previous)]);let lastWeek=null;if(past){const v=JSON.parse(past),pkeys=v.winners.map(r=>profileKey(r.uid)),names=pkeys.length?await command(['MGET',...pkeys]):[];lastWeek={week:previous,winners:v.winners.map((r,i)=>({rank:r.rank,username:names[i]?JSON.parse(names[i]).username||'Pioneer':'Pioneer',medal:r.medal||r.rank}))};}
 const ownRaw=await command(['HGET',weeklyAggregateKey(week),uid]),own=ownRaw?JSON.parse(ownRaw):null,rank=own?await command(['ZREVRANK',weeklyBoardKey(week),own.member]):null;
 const cosmeticsKey='arena:daily-cosmetics-v1:'+uid;
 const cosmetics: string[]=await command(['SMEMBERS',cosmeticsKey])||[];
 // Reconcile the current UTC week when milestones change.
 const milestones: Array<[number, string]>=[[2,"ocean"],[3,"aurora"],[4,"obsidian"],[5,"storm"],[6,"jade"],[7,"supernova"]];
 const missing=milestones.filter(([threshold,style])=>(own?.days||0)>=threshold&&!cosmetics.includes(style)).map(([,style])=>style);
 if(missing.length){
   await command(['SADD',cosmeticsKey,...missing]);
   cosmetics.push(...missing);
 }
 if(past){const winners=JSON.parse(past).winners;leaders.forEach((row,i)=>{const winner=winners.find(w=>w.uid===top[i].uid);if(winner)row.previousWeekMedal=winner.medal||winner.rank;});}
 return{week,leaders,position:rank===null?null:Number(rank)+1,completedDays:own?.days||0,cosmetics:cosmetics||[],cosmetic:true,lastWeek};
}

export {isStoreConfigured,hasPremium,claimPayment,grantPremium,getGameState,saveGameState,getClassicLeaderboard,recordClassicResult,getDailyChallenge,saveDailyChallenge,acquireDailyLock,releaseDailyLock,flipDailyCard,getReplayCredits,grantReplayCredit,consumeReplayCredit,startDailyChallenge,resetDailyChallenge,saveProfile,recordDailyAttempt,getDailyBest,recordDailyResult,recordDailyCompletion,getDailyMeta,getDailyLeaderboard,getPvpMatch,savePvpMatch,getUserPvpMatch,setUserPvpMatch,clearUserPvpMatch,getPvpQueue,setPvpQueue,clearPvpQueue,acquirePvpLock,releasePvpLock,acquirePvpMatchLock,releasePvpMatchLock,flipPvpCard,markPaymentPending,recordMetric,getMetricsReport,recordLoginReward,getLoginReward,getDailyWeeklyLeaderboard};

// Temporary summit measurement, isolated from historical attendance.
async function recordSummitMetric(day,subject,event){
 const now=Date.now();
 if(now<Date.parse('2026-11-17T00:00:00+01:00')||now>=Date.parse('2026-11-21T00:00:00+01:00'))return false;
 if(!['login','daily_started','daily_completed','daily_failed'].includes(event))return false;
 // Original free Daily attempts only, from UTC days in the measurement window.
 if(!/^2026-11-(17|18|19|20)$/.test(day))return false;
 const script=`local added=redis.call('SADD',KEYS[1],ARGV[1]);redis.call('EXPIRE',KEYS[1],7776000);redis.call('SET',KEYS[2],ARGV[2],'NX','EX',7776000);return added`;
 return Number(await command(['EVAL',script,2,'arena:summit-20261117:'+day+':'+event,'arena:summit-20261117:startedAt',subject,new Date().toISOString()]))===1;
}
async function getSummitReport(){
 const days=['2026-11-17','2026-11-18','2026-11-19','2026-11-20'];
 const events=['login','daily_started','daily_completed','daily_failed'];
 const keys=days.flatMap(day=>events.map(event=>'arena:summit-20261117:'+day+':'+event));
 const script=`local result={};for i=1,#KEYS,4 do
 for j=i,i+3 do table.insert(result,redis.call('SCARD',KEYS[j])) end
 table.insert(result,#redis.call('SINTER',KEYS[i+1],KEYS[i+2]))
 table.insert(result,#redis.call('SINTER',KEYS[i+1],KEYS[i+3]))
 end;return result`;
 const counts=await command(['EVAL',script,keys.length,...keys]);
 const startedAt=await command(['GET','arena:summit-20261117:startedAt']);
 return {startedAt,endsAt:'2026-11-20T23:00:00Z',rows:days.map((day,index)=>({
  day,
  ...Object.fromEntries(events.map((event,offset)=>[event,Number(counts[index*6+offset])||0])),
  measuredCompletions:Number(counts[index*6+4])||0,
  measuredFailures:Number(counts[index*6+5])||0
 }))};
}
export {recordSummitMetric,getSummitReport};
