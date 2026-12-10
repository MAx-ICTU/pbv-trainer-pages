export const intervals = [0, 5*60e3, 864e5, 3*864e5, 7*864e5];
export const emptyState = () => ({version:1, progress:{}, days:{}, session:null});
export const localDay = (now=Date.now()) => {const d=new Date(now);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;};
export function normalizeAnswer(value) {
  const s=String(value).trim();
  return /^\d{1,2}$/.test(s) && Number(s)>=1 && Number(s)<=99 ? String(Number(s)) : null;
}
export function filterRecords(records,{row='',ending='',query=''}={}) {
  const q=query.trim().toLowerCase();
  return records.filter(r=>(!row||r.row===row)&&(!ending||r.ending===ending)&&(!q||r.id.includes(q)||r.pbv===normalizeAnswer(q)));
}
export function recordAnswer(state,id,ok,mode='test',now=Date.now()) {
  const p=state.progress[id] ||= {correct:0,wrong:0,streak:0,error:false,recovery:0,last:0,due:0};
  p[ok?'correct':'wrong']++;p.streak=ok?p.streak+1:0;
  if(!ok){p.error=true;p.recovery=0;}else if(p.error){p.recovery++;if(p.recovery>=2){p.error=false;p.recovery=0;}}
  p.last=now;p.due=now+intervals[Math.min(p.streak,intervals.length-1)];
  const d=state.days[localDay(now)] ||= {correct:0,wrong:0,testCorrect:0,testTotal:0};
  d[ok?'correct':'wrong']++;if(mode==='test'){d.testTotal++;if(ok)d.testCorrect++;}
}
export function summary(state,records,now=Date.now()) {
  let seen=0,mastered=0,errors=0,correct=0,wrong=0,due=0;
  for(const r of records){const p=state.progress[r.id];if(!p)continue;seen++;if(p.streak>=3)mastered++;if(p.error)errors++;if(p.due<=now)due++;correct+=p.correct;wrong+=p.wrong;}
  return {seen,mastered,errors,correct,wrong,due,total:correct+wrong,accuracy:correct+wrong?Math.round(correct/(correct+wrong)*100):null};
}
export function makeQueue(records,state,{row='',ending='',onlyErrors=false,limit=10}={},now=Date.now(),random=Math.random) {
  const candidates=filterRecords(records,{row,ending}).filter(r=>!onlyErrors||state.progress[r.id]?.error);
  const priority=r=>{const p=state.progress[r.id];return p?.error?0:p&&p.due<=now?1:!p?2:3;};
  return candidates.map(r=>({r,score:priority(r),random:random()})).sort((a,b)=>a.score-b.score||a.random-b.random).slice(0,limit).map(x=>x.r.id);
}
export function validateState(input,records,datasetId) {
  if(!input||input.version!==1||input.datasetId!==datasetId||typeof input.progress!=='object'||!input.progress||Array.isArray(input.progress)||typeof input.days!=='object'||!input.days||Array.isArray(input.days))throw Error('Файл прогресса не подходит к этой таблице.');
  const out=emptyState();out.datasetId=datasetId;const ids=new Set(records.map(r=>r.id));
  const integer=(n,max=1e8)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
  const timestamp=n=>integer(n,8640000000000000);
  for(const [id,p] of Object.entries(input.progress)) {
    if(!ids.has(id)||!p||!integer(p.correct)||!integer(p.wrong)||!integer(p.streak)||p.streak>p.correct||p.correct+p.wrong===0||!integer(p.recovery,1)||typeof p.error!=='boolean'||!timestamp(p.last)||!timestamp(p.due))throw Error('Повреждены данные по ячейкам.');
    out.progress[id]={correct:p.correct,wrong:p.wrong,streak:p.streak,error:p.error,recovery:p.recovery,last:p.last,due:p.due};
  }
  const dayEntries=Object.entries(input.days);if(dayEntries.length>20000)throw Error('Слишком много записей статистики.');
  for(const [key,d] of dayEntries) {
    if(!/^\d{4}-\d{2}-\d{2}$/.test(key)||!d||!['correct','wrong','testCorrect','testTotal'].every(k=>integer(d[k]))||d.testCorrect>d.testTotal||d.testCorrect>d.correct||d.testTotal>d.correct+d.wrong)throw Error('Повреждена статистика.');
    out.days[key]={correct:d.correct,wrong:d.wrong,testCorrect:d.testCorrect,testTotal:d.testTotal};
  }
  const totals=Object.values(out.progress).reduce((a,p)=>[a[0]+p.correct,a[1]+p.wrong],[0,0]);
  const daily=Object.values(out.days).reduce((a,d)=>[a[0]+d.correct,a[1]+d.wrong],[0,0]);
  if(totals.some((n,i)=>n!==daily[i]))throw Error('Итоги прогресса и статистики не совпадают.');
  const s=input.session;
  if(s) {
    if(!['cards','test'].includes(s.mode)||!Array.isArray(s.ids)||!s.ids.length||s.ids.length>1082||new Set(s.ids).size!==s.ids.length||!s.ids.every(id=>ids.has(id))||!integer(s.index,s.ids.length)||!integer(s.correct,s.index+1)||!integer(s.wrong,s.index+1)||typeof s.answered!=='boolean'||(s.index===s.ids.length&&s.answered)||s.correct+s.wrong!==s.index+(s.answered?1:0)||typeof s.revealed!=='boolean'||typeof s.onlyErrors!=='boolean'||typeof s.row!=='string'||typeof s.ending!=='string'||(s.answered&&typeof s.lastOk!=='boolean'))throw Error('Повреждена сохранённая тренировка.');
    out.session={mode:s.mode,ids:[...s.ids],index:s.index,correct:s.correct,wrong:s.wrong,answered:s.answered,revealed:s.revealed,onlyErrors:s.onlyErrors,row:s.row,ending:s.ending,lastOk:s.answered?s.lastOk:null};
  }
  return out;
}
