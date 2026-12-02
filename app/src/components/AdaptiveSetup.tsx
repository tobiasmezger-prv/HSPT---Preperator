import {useMemo,useState} from 'react';
import {selectAdaptivePractice} from '../domain/adaptivePractice';
import {adaptiveMinutes,defaultAdaptiveMinutes} from '../domain/testPlan';
import {minimumGradedQuestions,reviewAccuracyBelow} from '../domain/skillAnalytics';
import type {InstalledBank} from '../domain/storage';
import type {Exposure} from '../domain/freshSelection';
import {sections,type Section,type Session} from '../domain/types';

export default function AdaptiveSetup({section,installed,sessions,exposures,disabled,starting,timerVisible,onToggleTimer,onStart}:{
  section:Section; installed:InstalledBank|null; sessions:Session[]; exposures:Exposure[];
  disabled:boolean; starting:boolean; timerVisible:boolean; onToggleTimer:()=>void;
  onStart:(minutes:number)=>void;
}) {
  const [minutes,setMinutes]=useState<number>(defaultAdaptiveMinutes);
  const {skills,targets,questions}=useMemo(
    ()=>selectAdaptivePractice(installed,section,minutes,sessions,exposures),
    [installed,section,minutes,sessions,exposures],
  );
  return <>
    <h1>{sections[section]} Adaptive Practice</h1>
    <section className="setup-card">
      <label htmlFor="adaptive-duration">Time limit</label>
      <select id="adaptive-duration" value={minutes} onChange={event=>setMinutes(Number(event.target.value))}>
        {adaptiveMinutes.map(duration=><option key={duration} value={duration}>{duration} minutes</option>)}
      </select>
      <label className="checkbox"><input type="checkbox" checked={timerVisible} onChange={onToggleTimer}/> Show timer when practice starts</label>
      {targets.length>0 ? <>
        <h2>Targeted skills</h2>
        <ul>{targets.map(skill=><li key={skill}>{skill}</li>)}</ul>
        <p role="status">{questions.length} unseen {questions.length===1?'question':'questions'} · {minutes} minutes</p>
      </> : <p className="notice" role="status">{
        !installed ? 'Download the question bank to start Adaptive Practice.'
          : !skills.length ? `No skills currently meet the review threshold of below ${reviewAccuracyBelow*100}% after ${minimumGradedQuestions} distinct graded questions.`
          : 'No unseen questions are available for the flagged skills in this section.'
      }</p>}
      {section==='reading'&&<p className="muted">Passage questions stay together. Every question in the group must target a flagged skill.</p>}
      {disabled&&<p className="notice">Finish any current practice and make sure progress can be saved before starting.</p>}
      <button className="primary large" disabled={disabled||starting||!questions.length} onClick={()=>onStart(minutes)}>
        {starting?'Saving practice…':'Begin Adaptive Practice →'}
      </button>
    </section>
  </>;
}
