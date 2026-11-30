import {renderToStaticMarkup} from 'react-dom/server';
import {expect,it} from 'vitest';
import SkillDiagnostics from '../src/components/SkillDiagnostics';
import bank from '../public/content/banks/all-sections-v0006.json';
import index from '../content/releases/all-sections-v0006.classification.json';
import taxonomy from '../src/domain/skillCategories.json';
import {complete,createSession} from '../src/domain/session';
import {sections,type Question,type Section,type Session} from '../src/domain/types';

const questions=bank.questions as Question[];
const categories:Record<string,{category:string}>=index.items;

function render(section:Section,sessions:Session[]=[]) {
  return renderToStaticMarkup(<SkillDiagnostics section={section} sessions={sessions}
    onSectionChange={()=>{}} onBack={()=>{}}/>);
}
function graded(questions:Question[],correctCount:number,startedAt=1000):Session {
  const session=complete(createSession(questions,'timed','mixed',startedAt),startedAt+30000);
  session.bankRelease=bank.releaseId;
  questions.forEach((question,i)=>{
    const key=question.guide!.correctChoiceId;
    session.responses[question.id]={
      answer:i<correctCount?key:key==='A'?'B':'A',
      flagged:false,approximateActiveMs:12000,
    };
  });
  return session;
}

it('renders all five section controls and the full taxonomy of each selected section',()=>{
  for (const section of Object.keys(taxonomy) as Section[]) {
    const html=render(section);
    expect(html).toContain(`aria-pressed="true">${sections[section]}</button>`);
    expect(html).toContain('Complete a practice session to see your skill results.');
    expect(html).not.toContain('No accuracy flags');
    expect(html.match(/<h3>/g)).toHaveLength(taxonomy[section].length);
    for (const label of taxonomy[section]) expect(html).toContain(`<h3>${label}</h3>`);
  }
});

it('flags first graded accuracy below 75% at 10 distinct questions and shows repeat performance separately',()=>{
  const synonyms=questions.filter(q=>categories[q.id].category==='Synonyms').slice(0,10);
  const small=render('verbal',[graded(synonyms.slice(0,9),0)]);
  expect(small).toContain('Building evidence');
  expect(small).not.toContain('Review accuracy');

  const onThreshold=render('verbal',[
    graded(synonyms,8),
    graded(questions.filter(q=>categories[q.id].category==='Synonyms').slice(10,12),1,40000),
  ]);
  expect(onThreshold).toContain('75%');
  expect(onThreshold).not.toContain('Review accuracy');

  const flagged=render('verbal',[graded(synonyms,7),graded(synonyms,10,40000)]);
  expect(flagged).toContain('1 skill to review');
  expect(flagged).toContain('Review accuracy');
  expect(flagged).toContain('70%');
  expect(flagged).toContain('85%');
  expect(flagged).toContain('12 sec');
  expect(flagged).toContain('20 measured');
  expect(flagged.indexOf('<h3>Synonyms</h3>')).toBeLessThan(flagged.indexOf('<h3>Verbal classification</h3>'));
});

it('shows unanswered results separately and leaves temporary practice out of dashboard evidence',()=>{
  const math=questions.find(q=>q.id==='mat-a1-001')!;
  const omitted=complete(createSession([math],'timed','mixed',1000),2000);
  const html=render('mathematics',[omitted,{...graded([math],1),temporary:true}]);
  expect(html).toContain('100% of questions shown');
  expect(html).toContain('0 measured answers');
  expect(html).not.toContain('No accuracy flags');
});
