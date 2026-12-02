import 'fake-indexeddb/auto';
import {deleteDB} from 'idb';
import {beforeEach,expect,it} from 'vitest';
import bank from '../public/content/banks/all-sections-v0006.json';
import manifest from '../content/releases/all-sections-v0006.manifest.json';
import index from '../content/releases/all-sections-v0006.classification.json';
import {selectAdaptivePractice} from '../src/domain/adaptivePractice';
import {parseBackup} from '../src/domain/backup';
import {complete,createSession} from '../src/domain/session';
import {computeSkillAnalytics} from '../src/domain/skillAnalytics';
import {beginPlannedPractice,installBank,loadProgress,saveSession,type InstalledBank} from '../src/domain/storage';
import {planSession,sessionTitle,targetCount} from '../src/domain/testPlan';
import type {Section,Session} from '../src/domain/types';

const installed={bank,manifest} as unknown as InstalledBank;
const categories:Record<string,{category:string}>=index.items;
const targets={verbal:'Synonyms',quantitative:'Number series',reading:'Vocabulary',
  mathematics:'Procedural operations',language:'Spelling'} satisfies Record<Section,string>;

function skillQuestions(section:Section,category:string) {
  return installed.bank.questions.filter(q=>q.section===section&&categories[q.id].category===category);
}

function history(questions:InstalledBank['bank']['questions'],correct=0):Session {
  const session=createSession(questions,'timed','mixed',1000);
  session.bankRelease=bank.releaseId;
  questions.forEach((q,i)=>{
    const key=q.guide!.correctChoiceId;
    session.responses[q.id].answer=i<correct?key:key==='A'?'B':'A';
  });
  return complete(session,2000);
}

beforeEach(async()=>{await deleteDB('hspt-practice');});

it.each(Object.entries(targets))('targets unseen questions in %s', (name,category)=>{
  const section=name as Section;
  const past=skillQuestions(section,category).slice(0,11);
  const attempt=history(past,8);
  const selection=selectAdaptivePractice(installed,section,14,[attempt],[]);
  expect(selection.targets).toEqual([category]);
  expect(selection.questions.length).toBeGreaterThan(0);
  expect(selection.questions.length).toBeLessThanOrEqual(targetCount(section,'adaptive',14));
  expect(selection.questions.every(q=>q.section===section&&categories[q.id].category===category&&
    !past.some(old=>old.id===q.id))).toBe(true);
  expect(new Set(selection.questions.map(q=>q.id)).size).toBe(selection.questions.length);
});

it('requires distinct graded evidence and excludes aborted practice from diagnostic eligibility',()=>{
  const questions=skillQuestions('verbal','Synonyms');
  const weak=history(questions.slice(0,9));
  const aborted={...history(questions.slice(20,25)),status:'aborted' as const};
  const repeated=history(questions.slice(0,9));
  expect(selectAdaptivePractice(installed,'verbal',10,[weak,repeated,aborted],[]).skills).toEqual([]);
  expect(selectAdaptivePractice(installed,'verbal',10,[history(questions.slice(0,12),9)],[]).skills).toEqual([]);
});

it('keeps Reading passages intact and excludes seen items even after cooldown',()=>{
  const reading=installed.bank.questions.filter(q=>q.section==='reading');
  const skills=[...new Set(reading.map(q=>categories[q.id].category))];
  const attempts=skills.map(skill=>history(skillQuestions('reading',skill).slice(0,10)));
  const first=selectAdaptivePractice(installed,'reading',10,attempts,[]);
  const selected=first.questions.find(q=>q.passage)!;
  expect(selected).toBeDefined();
  for (const question of first.questions.filter(q=>q.passage)) {
    expect(first.questions.filter(q=>q.passage?.id===question.passage!.id)).toEqual(
      expect.arrayContaining(reading.filter(q=>q.passage?.id===question.passage!.id)),
    );
  }
  const next=selectAdaptivePractice(installed,'reading',10,attempts,[
    {questionId:selected.id,lastEncounteredAt:1,lastSessionId:'old',encounterCount:1,outcomes:{}},
  ]);
  expect(next.questions.some(q=>q.passage?.id===selected.passage!.id)).toBe(false);
  const vocabulary=history(skillQuestions('reading','Vocabulary').slice(0,10));
  expect(selectAdaptivePractice(installed,'reading',10,[vocabulary],[]).questions.every(q=>!q.passage)).toBe(true);
});

it('saves a single adaptive session, keeps its deadline and feeds completed results back into analytics',async()=>{
  await installBank(installed);
  const past=history(skillQuestions('language','Spelling').slice(0,10),7);
  await saveSession(past);
  const starts=await Promise.all([
    beginPlannedPractice('language','adaptive','timed',0,false,10000,'mixed',14),
    beginPlannedPractice('language','adaptive','timed',0,false,10001,'mixed',14),
  ]);
  const [active]=starts;
  expect(starts[1]).toEqual(active);
  expect(active.durationMs).toBe(840000);
  expect(active.deadlineAt).toBe(active.startedAt+840000);
  expect(sessionTitle(active)).toBe('Language · Adaptive Practice');
  expect(parseBackup(JSON.stringify({format:'hspt-progress',version:1,...await loadProgress()})).sessions)
    .toContainEqual(expect.objectContaining({id:active.id,deadlineAt:active.deadlineAt}));

  const answered=structuredClone(active);
  for(const q of answered.questions) answered.responses[q.id].answer=q.guide!.correctChoiceId;
  await saveSession(complete(answered,20000),active,20000);
  const progress=await loadProgress();
  const stats=computeSkillAnalytics(progress.sessions).sections.language.find(row=>row.category==='Spelling');
  expect(stats?.distinctGraded).toBe(10+active.questions.length);
  expect(selectAdaptivePractice(installed,'language',10,progress.sessions,progress.exposures)
    .questions.some(q=>active.questions.some(old=>old.id===q.id))).toBe(false);

  const invalid={...active,durationMs:900000,deadlineAt:active.startedAt+900000};
  expect(()=>parseBackup(JSON.stringify({format:'hspt-progress',version:1,sessions:[invalid],exposures:[]}))).toThrow();
  expect(()=>planSession([{section:'language',questions:active.questions}],'adaptive','timed',10000,15)).toThrow();
});

it('expires at the original adaptive deadline and discards a late answer',async()=>{
  await installBank(installed);
  await saveSession(history(skillQuestions('mathematics','Procedural operations').slice(0,10)));
  const active=await beginPlannedPractice('mathematics','adaptive','timed',0,false,5000);
  expect(active.durationMs).toBe(600000);
  const late=structuredClone(active);
  const question=late.questions[0];
  late.responses[question.id].answer=question.guide!.correctChoiceId;
  const expired=await saveSession(late,active,active.deadlineAt!+1000);
  expect(expired).toMatchObject({status:'expired',completedAt:active.deadlineAt});
  expect(expired.responses[question.id].answer).toBeNull();
});
