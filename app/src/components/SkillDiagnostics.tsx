import {useEffect,useMemo,useRef} from 'react';
import {computeSkillAnalytics,minimumGradedQuestions,needsSkillReview,reviewAccuracyBelow,type SkillPerformance} from '../domain/skillAnalytics';
import {testOrder,presets} from '../domain/testPlan';
import {sections,type Section,type Session} from '../domain/types';

const percent=new Intl.NumberFormat('en',{style:'percent',maximumFractionDigits:1});

function SkillCard({skill}:{skill:SkillPerformance}) {
  const review=needsSkillReview(skill);
  const firstAccuracy=skill.firstGradedAccuracy;
  return <li className="diagnostic-card">
    <h3>{skill.category}</h3>
    {skill.presented===0 ? <p className="diagnostic-empty">No recorded questions</p> : <>
      <div className="diagnostic-score">
        <strong>{firstAccuracy===null?'—':percent.format(firstAccuracy)}</strong>
        <span>First graded accuracy</span>
      </div>
      {firstAccuracy!==null&&<div className="diagnostic-meter" aria-hidden="true">
        <div style={{width:`${firstAccuracy*100}%`}}/>
      </div>}
      <p className={review?'diagnostic-review':'diagnostic-evidence'}>
        {review&&<strong>Review accuracy · </strong>}
        {skill.distinctGraded} distinct graded {skill.distinctGraded===1?'question':'questions'}
        {skill.distinctGraded<minimumGradedQuestions&&' · Building evidence'}
      </p>
      <dl className="diagnostic-metrics">
        <div>
          <dt>All graded answers</dt>
          <dd>{skill.accuracy===null?'—':percent.format(skill.accuracy)}
            <small>{skill.correct} correct · {skill.incorrect} incorrect</small>
          </dd>
        </div>
        <div>
          <dt>Unanswered</dt>
          <dd>{skill.unanswered} of {skill.presented}
            {skill.unansweredRate!==null&&<small>{percent.format(skill.unansweredRate)} of questions shown</small>}
          </dd>
        </div>
        <div>
          <dt>Avg. attention</dt>
          <dd>{skill.averageApproximateActiveMs===null?'—':`${Math.round(skill.averageApproximateActiveMs/1000)} sec`}
            <small>{skill.measuredResponses} measured {skill.measuredResponses===1?'answer':'answers'}</small>
          </dd>
        </div>
      </dl>
      {skill.ungraded>0&&<p className="diagnostic-evidence">
        {skill.ungraded} {skill.ungraded===1?'answer has':'answers have'} no verified key.
      </p>}
    </>}
  </li>;
}

export default function SkillDiagnostics({sessions,section,onSectionChange,onBack,onAdaptive}:{
  sessions:readonly Session[];
  section:Section;
  onSectionChange:(section:Section)=>void;
  onBack:()=>void;
  onAdaptive?:(section:Section)=>void;
}) {
  const analytics=useMemo(()=>computeSkillAnalytics(sessions.filter(session=>!session.temporary)),[sessions]);
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>{heading.current?.focus();},[]);
  const skills=analytics.sections[section];
  const review=skills.filter(needsSkillReview);
  const otherSkills=skills.filter(skill=>!needsSkillReview(skill));
  const hasResults=skills.some(skill=>skill.presented>0);
  const hasEnoughEvidence=skills.some(skill=>skill.distinctGraded>=minimumGradedQuestions);
  const pace=Math.round(presets[section].minutes*60/presets[section].questions);

  return <section className="diagnostics">
    <button className="text-button" onClick={onBack}>← Progress</button>
    <h1 ref={heading} tabIndex={-1}>Skill diagnostics</h1>
    <p className="diagnostic-intro">See accuracy, unanswered questions, and attention time from completed practice in this browser.</p>
    <div className="diagnostic-sections" role="group" aria-label="Practice section">
      {testOrder.map(id=><button key={id} aria-pressed={id===section} onClick={()=>onSectionChange(id)}>
        {sections[id]}
      </button>)}
    </div>

    <section aria-labelledby="diagnostic-section-heading">
      <div className="diagnostic-heading">
        <h2 id="diagnostic-section-heading">{sections[section]} skills</h2>
        {hasResults&&<p role="status">{review.length
          ?`${review.length} ${review.length===1?'skill':'skills'} to review`
          :hasEnoughEvidence?'No accuracy flags':'Building evidence'}</p>}
      </div>
      {review.length>0&&onAdaptive&&<button className="diagnostic-adaptive" onClick={()=>onAdaptive(section)}>Adaptive Practice →</button>}
      {!hasResults&&<p className="notice">
        {analytics.completedSessions===0
          ?'Complete a practice session to see your skill results.'
          :'There are no categorized results for this section yet.'}
      </p>}
      <ul className="diagnostic-grid" role="list">
        {[...review,...otherSkills].map(skill=><SkillCard key={skill.category} skill={skill}/>)}
      </ul>
    </section>

    <div className="diagnostic-notes">
      <p>Accuracy is flagged below {percent.format(reviewAccuracyBelow)} after {minimumGradedQuestions} distinct graded questions. The first graded answer for each question counts toward that flag.</p>
      <p>Attention time is approximate. A full {sections[section]} section allows about {pace} seconds per question on average.</p>
      {analytics.unclassifiedItems>0&&<p>
        {analytics.unclassifiedItems} historical {analytics.unclassifiedItems===1?'question was':'questions were'} excluded because a verified skill category was unavailable.
      </p>}
    </div>
  </section>;
}
