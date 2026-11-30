import 'fake-indexeddb/auto';
import {deleteDB} from 'idb';
import {beforeEach,expect,it} from 'vitest';
import latest from '../public/content/banks/all-sections-v0006.json';
import previous from '../public/content/banks/all-sections-v0005.json';
import {legacyQuestions} from '../src/data/questions.legacy';
import {createSession,complete} from '../src/domain/session';
import {computeSkillAnalytics,loadSkillAnalytics,type SkillAnalytics} from '../src/domain/skillAnalytics';
import {saveSession} from '../src/domain/storage';
import type {Choice,Question,Section,Session} from '../src/domain/types';

beforeEach(async()=>{await deleteDB('hspt-practice');});

function question(id:string, bank=latest):Question {
  const match=bank.questions.find(q=>q.id===id);
  if (!match) throw new Error(`Missing fixture question ${id}`);
  return match as Question;
}
function session(questions:Question[], startedAt=1000):Session {
  return complete(createSession(questions,'timed','mixed',startedAt),startedAt+5000);
}
function answer(session:Session,question:Question,choice:Choice,approximateActiveMs:number) {
  session.responses[question.id]={answer:choice,flagged:false,approximateActiveMs};
}
function row(result:SkillAnalytics,section:Section,category:string) {
  return result.sections[section].find(item=>item.category===category);
}

it('loads saved practice and returns every category with graded observations in all five sections',async()=>{
  const bankQuestions=[
    question('ver-a1-001'),question('gb2-001'),question('rea-a1-001'),
    question('mat-a1-001'),question('lan-a1-001'),
  ];
  const saved=session(bankQuestions);
  saved.bankRelease=latest.releaseId;
  saved.testKind='full';
  for (const q of bankQuestions) answer(saved,q,q.guide!.correctChoiceId,1200);
  await saveSession(saved);

  const result=await loadSkillAnalytics();
  expect(Object.values(result.sections).flat()).toHaveLength(30);
  const observed=Object.values(result.sections).map(rows=>rows.find(item=>item.presented)?.category);
  expect(observed).toEqual(['Synonyms','Number series','Integration of ideas','Procedural operations','Usage: find the error']);
  expect(Object.values(result.sections).flat().filter(item=>item.presented)).toEqual(
    observed.map(category=>expect.objectContaining({category,correct:1,accuracy:1,averageApproximateActiveMs:1200})),
  );
  expect(row(result,'language','Spelling')).toMatchObject({presented:0,accuracy:null,unansweredRate:null});
});

it('tracks attempts, omissions, first graded results and measured timing separately',()=>{
  const q=question('gb2-001');
  const older=session([q],1000);
  answer(older,q,'B',1200);
  const later=session([q],10000);
  answer(later,q,'A',2800);
  const zeroTiming=session([q],20000);
  answer(zeroTiming,q,'A',0);
  const unknownKey=session([{...q,guide:undefined}],30000);
  answer(unknownKey,q,'A',500);
  const expired={...session([q],40000),status:'expired' as const};
  const active={...older,id:'active',status:'active' as const};
  const aborted={...later,id:'aborted',status:'aborted' as const};
  const result=computeSkillAnalytics([later,expired,active,zeroTiming,unknownKey,aborted,older]);

  expect(result.completedSessions).toBe(5);
  expect(row(result,'quantitative','Number series')).toMatchObject({
    presented:5,correct:2,incorrect:1,unanswered:1,ungraded:1,
    distinctAttempted:1,distinctGraded:1,accuracy:2/3,firstGradedAccuracy:0,
    unansweredRate:1/5,measuredResponses:2,averageApproximateActiveMs:2000,
  });
});

it('recovers exact legacy snapshots and keeps unreviewable history outside category denominators',()=>{
  const legacy={...legacyQuestions.find(q=>q.id==='dev-01')!,section:undefined,guide:undefined};
  const old=session([legacy]);
  answer(old,legacy,legacyQuestions.find(q=>q.id==='dev-01')!.guide!.correctChoiceId,0);
  const retired=question('barrons-1-225',previous);
  const oldLanguage=question('barrons-1-259',previous);
  const beforeIndex=session([oldLanguage,question('ver-a1-001',previous)],3000);
  beforeIndex.bankRelease='all-sections-v0004';
  answer(beforeIndex,oldLanguage,'A',300);
  const revised=question('barrons-1-259');
  const demo={...legacy,id:'demo',dummy:true};
  const archived=session([retired,demo],5000);
  archived.bankRelease=previous.releaseId;
  const current=session([revised],10000);
  current.bankRelease=latest.releaseId;
  answer(current,revised,'A',300);

  const result=computeSkillAnalytics([old,beforeIndex,archived,current]);
  expect(result).toMatchObject({unclassifiedItems:2,demoItemsExcluded:1});
  expect(row(result,'quantitative','Number series')).toMatchObject({correct:1,averageApproximateActiveMs:null});
  expect(row(result,'language','Punctuation')).toMatchObject({correct:1,measuredResponses:1});
  expect(row(result,'verbal','Synonyms')).toMatchObject({unanswered:1});
});
