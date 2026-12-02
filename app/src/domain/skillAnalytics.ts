import {legacyQuestions} from '../data/questions.legacy';
import {gradeSession} from './scoring';
import {isCompleted} from './session';
import taxonomy from './skillCategories.json';
import {loadSessions} from './storage';
import type {Question, Section, Session} from './types';

type Classification = {category:string; review?:string};
type ClassificationIndex = {releaseId:string; bankChecksum:string; items:Record<string,Classification>};
type Category = (typeof taxonomy)[Section][number];

const indexes = Object.values(import.meta.glob<ClassificationIndex>(
  '../../content/releases/*.classification.json', {eager:true, import:'default'},
));
const manifests = Object.values(import.meta.glob<{releaseId:string; publishedAt:string}>(
  '../../content/releases/*.manifest.json', {eager:true, import:'default'},
));
const publishedAt = new Map(manifests.map(m=>[m.releaseId, Date.parse(m.publishedAt)]));
indexes.sort((a,b)=>(publishedAt.get(b.releaseId)??0)-(publishedAt.get(a.releaseId)??0));
const byRelease = new Map(indexes.map(index=>[index.releaseId,index]));
const latestById = new Map<string,Classification>();
const earliestById = new Map<string,Classification>();
for (const index of indexes) {
  for (const [id,entry] of Object.entries(index.items)) {
    if (!latestById.has(id)) latestById.set(id,entry);
    earliestById.set(id,entry);
  }
}

const legacyById = new Map(legacyQuestions.map(question=>[question.id,question]));
const legacyCategories:Partial<Record<Question['skill'],Category>> = {
  sequence_additive:'Number series', sequence_multiplicative:'Number series',
  numeric_comparison:'Non-geometric comparison', number_manipulation:'Number manipulation',
  symbolic_pattern:'Number manipulation', odd_one_out:'Number manipulation',
};
const legacyComparisonIds = new Set(['quant-094','quant-096','quant-099']);

function categoryFor(question:Question,section:Section,release?:string):Category|undefined {
  const ownIndex=release===undefined?undefined:byRelease.get(release);
  // For revision-one snapshots that predate the index, use the first recorded
  // classification, including any review flag on the original question.
  const entry=ownIndex
    ? ownIndex.items[question.id]
    : (question.revision===undefined||question.revision===1?earliestById:latestById).get(question.id);
  if (entry) return !entry.review&&taxonomy[section].includes(entry.category)?entry.category:undefined;

  const legacy=legacyById.get(question.id);
  if (section==='quantitative' && legacy && legacy.stem===question.stem &&
      legacy.skill===question.skill && JSON.stringify(legacy.choices)===JSON.stringify(question.choices)) {
    return legacyComparisonIds.has(question.id)?'Non-geometric comparison':legacyCategories[legacy.skill];
  }
}

export type SkillPerformance = {
  category:Category;
  presented:number;
  correct:number;
  incorrect:number;
  unanswered:number;
  ungraded:number;
  distinctAttempted:number;
  distinctGraded:number;
  // Rates are fractions from 0 to 1. Null indicates no eligible observations.
  accuracy:number|null;
  firstGradedAccuracy:number|null;
  unansweredRate:number|null;
  measuredResponses:number;
  averageApproximateActiveMs:number|null;
};

export const minimumGradedQuestions=10;
export const reviewAccuracyBelow=0.75;

export function needsSkillReview(skill:SkillPerformance) {
  return skill.distinctGraded>=minimumGradedQuestions &&
    skill.firstGradedAccuracy!==null && skill.firstGradedAccuracy<reviewAccuracyBelow;
}

export function indexedCategory(question:Question,release:string,checksum:string) {
  const index=byRelease.get(release);
  if(index?.bankChecksum!==checksum||!question.section)return;
  const entry=index.items[question.id];
  return entry&&!entry.review&&taxonomy[question.section].includes(entry.category)?entry.category:undefined;
}

function newCategory(category:Category) {
  return {
    category, presented:0, correct:0, incorrect:0, unanswered:0, ungraded:0,
    attempted:new Set<string>(), firstGraded:new Map<string,boolean>(),
    measuredResponses:0, activeMs:0,
  };
}

type Accumulator = ReturnType<typeof newCategory>;
function summarize(row:Accumulator):SkillPerformance {
  const {category,presented,correct,incorrect,unanswered,ungraded,measuredResponses}=row;
  const graded=correct+incorrect;
  const distinctGraded=row.firstGraded.size;
  let firstCorrect=0;
  for (const outcome of row.firstGraded.values()) if (outcome) firstCorrect++;
  return {
    category,presented,correct,incorrect,unanswered,ungraded,measuredResponses,
    distinctAttempted:row.attempted.size, distinctGraded,
    accuracy:graded?correct/graded:null,
    firstGradedAccuracy:distinctGraded?firstCorrect/distinctGraded:null,
    unansweredRate:presented?unanswered/presented:null,
    averageApproximateActiveMs:measuredResponses?row.activeMs/measuredResponses:null,
  };
}

export type SkillAnalytics = {
  sections:Record<Section,SkillPerformance[]>;
  completedSessions:number;
  unclassifiedItems:number;
  demoItemsExcluded:number;
};

/** Compute local skill metrics from persisted question snapshots and responses. */
export function computeSkillAnalytics(sessions:readonly Session[]):SkillAnalytics {
  const sections=Object.keys(taxonomy) as Section[];
  const rows=new Map(sections.map(section=>[
    section,new Map(taxonomy[section].map(category=>[category,newCategory(category)])),
  ]));
  const completed=sessions.filter(isCompleted).sort((a,b)=>a.startedAt-b.startedAt||a.id.localeCompare(b.id));
  let unclassifiedItems=0;
  let demoItemsExcluded=0;

  for (const session of completed) {
    for (const {question,outcome} of gradeSession(session).items) {
      if (question.dummy) {
        demoItemsExcluded++;
        continue;
      }
      const section=question.section??session.section??'quantitative';
      const sectionRows=rows.get(section);
      const category=sectionRows?categoryFor(question,section,session.bankRelease):undefined;
      const row=category===undefined?undefined:sectionRows?.get(category);
      if (!row) {
        unclassifiedItems++;
        continue;
      }

      row.presented++;
      row[outcome]++;
      if (outcome!=='unanswered') row.attempted.add(question.id);
      if (outcome==='correct'||outcome==='incorrect') {
        if (!row.firstGraded.has(question.id)) row.firstGraded.set(question.id,outcome==='correct');
        const ms=session.responses[question.id]?.approximateActiveMs;
        if (Number.isFinite(ms)&&ms>0) {
          row.measuredResponses++;
          row.activeMs+=ms;
        }
      }
    }
  }

  return {
    sections:Object.fromEntries(sections.map(section=>[
      section,[...rows.get(section)!.values()].map(summarize),
    ])) as SkillAnalytics['sections'],
    completedSessions:completed.length,unclassifiedItems,demoItemsExcluded,
  };
}

export async function loadSkillAnalytics():Promise<SkillAnalytics> {
  return computeSkillAnalytics(await loadSessions());
}
