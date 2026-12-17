const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const {startRedis} = require('./redis-helper.cjs');

(async () => {
  const redis = await startRedis();
  if (!redis) throw Error('PvP metrics require local Redis');
  try {
    const source = fs.readFileSync('lib/store.ts','utf8');
    const code = source.slice(source.indexOf('const pvpOpenPrefix'),source.indexOf('// Weekly cosmetic progression.'));
    const store = vm.runInNewContext(code.replaceAll('export async','async') + ';({recordPvpOpen,getPvpOpenReport})',{command:redis.command,Date,JSON,Math});
    const day = offset => new Date(Date.now() - offset * 86400000).toISOString().slice(0,10);
    const stamp = d => d + 'T09:00:00.000Z';
    assert.equal((await store.getPvpOpenReport(90)).rows.length,0);
    await Promise.all(Array.from({length:10},()=>store.recordPvpOpen(day(2),'fixture-a',stamp(day(2)))));
    await store.recordPvpOpen(day(2),'fixture-b',stamp(day(2)));
    await store.recordPvpOpen(day(0),'fixture-c',new Date().toISOString());
    assert.equal(await redis.command(['DBSIZE']),3,'only two daily sets and the collection timestamp');
    const ttl=await redis.command(['TTL','arena:metrics:pvp-open-v1:'+day(0)]);
    assert(ttl>0 && ttl<=35*86400);
    const report=await store.getPvpOpenReport(90);
    assert.deepEqual(JSON.parse(JSON.stringify(report.rows)),[
      {day:day(0),users:1,partial:true},{day:day(1),users:0,partial:false},{day:day(2),users:2,partial:true},
    ]);
    assert.equal(report.startedAt,stamp(day(2)));
    assert.equal(JSON.stringify(report).includes('fixture-'),false);
    console.log('PvP opens: exact concurrent dedupe, retention, zero vs. unmeasured, partial days and aggregate-only report passed.');
  } finally { await redis.stop(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
