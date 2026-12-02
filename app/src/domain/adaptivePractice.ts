import {pickFresh,type Exposure} from './freshSelection';
import {computeSkillAnalytics,indexedCategory,needsSkillReview} from './skillAnalytics';
import {isAdaptiveDuration,targetCount} from './testPlan';
import type {Question,Section,Session} from './types';
import type {InstalledBank} from './storage';

export function selectAdaptivePractice(
  installed:InstalledBank|null, section:Section, minutes:number,
  sessions:readonly Session[], exposures:readonly Exposure[],
) {
  if (!isAdaptiveDuration(minutes*60000)) throw new Error('Choose a supported Adaptive Practice duration.');
  const skills=computeSkillAnalytics(sessions.filter(session=>!session.temporary)).sections[section]
    .filter(needsSkillReview).sort((a,b)=>a.firstGradedAccuracy!-b.firstGradedAccuracy!);
  const weak=new Set(skills.map(skill=>skill.category));
  const questions:Question[]=[];
  if (!installed||!weak.size) return {skills:[...weak],questions,targets:[]};

  const {bank,manifest}=installed;
  const seen=new Set(exposures.map(exposure=>exposure.questionId));
  for (const session of sessions) for (const question of session.questions) seen.add(question.id);
  const priority=new Map(skills.map((skill,position)=>[skill.category,position]));
  const eligible:{question:Question;rank:number}[]=[];
  const blockedPassages=new Set<string>();
  for (const question of bank.questions) {
    if (question.section!==section) continue;
    const category=indexedCategory(question,manifest.releaseId,manifest.checksum);
    const alreadySeen=seen.has(question.id)||(question.provenance?.priorId&&seen.has(question.provenance.priorId));
    const rank=category===undefined?undefined:priority.get(category);
    if (!question.dummy&&!alreadySeen&&rank!==undefined) eligible.push({question,rank});
    else if (question.passage) blockedPassages.add(question.passage.id);
  }
  // Filter complete passage groups before using the ordinary bounded set builder.
  const pool=eligible.sort((a,b)=>a.rank-b.rank).map(({question})=>question)
    .filter(question=>!question.passage||!blockedPassages.has(question.passage.id));
  const picked=pickFresh(pool,'mixed',[],[],targetCount(section,'adaptive',minutes),false,0,()=>0.5);
  const pickedCategories=new Set(picked.map(question=>indexedCategory(question,manifest.releaseId,manifest.checksum)));
  return {skills:[...weak],questions:picked,targets:[...weak].filter(skill=>pickedCategories.has(skill))};
}
