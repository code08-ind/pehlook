'use client';

import {
  Button,
  ButtonGroup,
  Card,
  CardHeader,
  CardPanel,
  ChartAxis,
  ChartLegend,
  DropDown,
  GradientCard,
  Icon,
  IconButton,
  LineAreaChart,
  Nav,
  NavLink,
  PersonRow,
  RangeSlider,
  ThickProgress,
} from '../ui';

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug'];
const lines = [
  [62, 45],
  [68, 92],
  [74, 112],
  [66, 60],
  [90, 42],
  [96, 82],
  [70, 74],
  [92, 106],
].map(([value = 0, second = 0], i) => ({
  label: months[i] ?? '',
  value,
  text: `${value}`,
  second: { value: second, text: `${second}` },
}));
const rail = ['home', 'insights', 'calendar', 'folder', 'mail', 'settings'] as const;
const courses = [
  ['pink', 'Expand Your\nEnglish Vocabulary', 'Learn new useful words', 'Nov 22, 2024'],
  ['peri', 'Build Strong\nGrammar Skills', 'Clear rules with examples', 'Nov 12, 2024'],
  ['coral', 'Master Everyday\nConversations', 'Practice real-life dialogues', 'Nov 30, 2024'],
] as const;

export function Dashboard() {
  return (
    <main className="reference">
      <div className="reference-nav">
        <Nav label="Top">
          {['Dashboard', 'Speaking', 'Progress', 'Courses'].map((label, i) => (
            <NavLink key={label} href="#" label={label} current={i === 0} />
          ))}
        </Nav>
      </div>
      <div className="reference-rail">
        <Nav label="Side" direction="down">
          {rail.map((icon, i) => (
            <NavLink key={icon} href="#" icon={icon} label={icon} current={i === 0} />
          ))}
        </Nav>
      </div>
      <h1>Good morning, Ethan</h1>
      <div className="reference-chart">
        <Card>
          <CardHeader title="Performance Chart" text="Track results and watch your progress rise.">
            <ButtonGroup label="Time">
              <Button tone="white">Week</Button>
              <Button>Month</Button>
              <Button tone="white">Year</Button>
            </ButtonGroup>
          </CardHeader>
          <ChartLegend
            items={[
              { label: 'Theory', tone: 'peri' },
              { label: 'Practice', tone: 'coral' },
              { label: 'Lexicon', tone: 'pink' },
            ]}
          />
          <LineAreaChart
            label="Performance"
            points={lines}
            height={160}
            range={[2, 4]}
            callout={{ index: 3, figure: '+24%', text: 'Recent Lessons this week: 23' }}
          />
          <RangeSlider label="Months" labels={months} value={[2, 4]} onChange={() => undefined} />
          <ChartAxis labels={months} />
        </Card>
      </div>
      <div className="reference-progress">
        <Card>
          <CardHeader title="Student Progress" text="Weekly learning activity">
            <DropDown label="Time" options={[{ value: 'm', label: 'Last Month' }]} />
          </CardHeader>
          <CardPanel>
            <ThickProgress label="Finished Lessons" value="65/100%" share={0.65} />
            <ThickProgress label="Ongoing Lessons" value="38/100%" share={0.38} tone="pink" />
          </CardPanel>
        </Card>
      </div>
      <div className="reference-friends">
        <Card>
          <CardHeader title="Friends Score" text="See how you rank among friends">
            <DropDown label="Time" options={[{ value: 'w', label: 'Last Week' }]} />
          </CardHeader>
          <PersonRow name="Sophia Bennett" figure="57%" share={0.57} />
          <PersonRow name="Jack Brown" figure="42%" share={0.47} />
          <PersonRow name="Charlotte Anderson" figure="84%" share={0.84} />
        </Card>
      </div>
      <div className="reference-courses">
        <Card>
          <CardHeader title="Select a course" text="Start learning today.">
            <IconButton icon="expand" label="Open" />
          </CardHeader>
          {courses.map(([tone, title, text, date]) => (
            <GradientCard
              key={tone}
              tone={tone}
              title={title}
              text={text}
              date={date}
              alert={<IconButton small icon="bell" label={title} />}
              action={
                <Button className="ph-button-small">
                  Join Now
                  <Icon name="arrowRight" side={20} />
                </Button>
              }
            />
          ))}
        </Card>
      </div>
    </main>
  );
}
