'use client';

import type { ChartRange } from '@pehlook/tokens';
import { translator } from '@pehlook/shared';
import { useState } from 'react';
import {
  Button,
  ButtonGroup,
  Card,
  CardHeader,
  CardPanel,
  ChartAxis,
  ChartLegend,
  DropDown,
  ErrorNote,
  GradientCard,
  Icon,
  IconButton,
  LineAreaChart,
  Logo,
  Nav,
  NavLink,
  PersonRow,
  RangeSlider,
  Skeleton,
  TextField,
  ThickProgress,
  TrustLabel,
} from '../ui';

const t = translator('en');
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug'];
const points = [140, 120, 160, 180, 220, 150, 240, 230].map((value, i) => ({
  label: months[i] ?? '',
  value,
  text: `${value}`,
  second: { value: [110, 210, 150, 260, 100, 70, 190, 250][i] ?? 0, text: 'second' },
}));
const rail = ['home', 'insights', 'calendar', 'folder', 'mail', 'settings'] as const;
const periods = [
  { value: 'month', label: 'Last month' },
  { value: 'week', label: 'Last week' },
];

export function Gallery() {
  const [range, setRange] = useState<ChartRange>([2, 5]);
  const [period, setPeriod] = useState('month');
  const [alert, setAlert] = useState(false);
  const [message, setMessage] = useState('');
  return (
    <main className="gallery">
      <div className="gallery-top">
        <Logo size={60} />
        <Nav label="Top pages">
          {['Dashboard', 'Items', 'Insights', 'Plan'].map((label, i) => (
            <NavLink key={label} href="#top" label={label} current={i === 0} />
          ))}
        </Nav>
        <ButtonGroup label="Tools">
          <IconButton icon="search" label="Search" />
          <IconButton icon="bell" label="Alerts, 2 new" dot />
        </ButtonGroup>
      </div>
      <div className="gallery-main">
        <Nav label="Shop pages" direction="down">
          {rail.map((icon, i) => (
            <NavLink key={icon} href="#top" icon={icon} label={icon} current={i === 0} />
          ))}
        </Nav>
        <div className="gallery-column">
          <Card>
            <CardHeader title="Previews" text="How often your items are tried.">
              <ButtonGroup label={t('chart.range')}>
                <Button tone="white">{t('chart.week')}</Button>
                <Button>{t('chart.month')}</Button>
                <Button tone="white" disabled>
                  {t('chart.year')}
                </Button>
              </ButtonGroup>
            </CardHeader>
            <ChartLegend
              items={[
                { label: 'Previews', tone: 'peri' },
                { label: 'Visits', tone: 'coral' },
                { label: 'Selected', tone: 'pink' },
              ]}
            />
            <LineAreaChart
              label="Previews by month"
              points={points}
              range={range}
              callout={{ index: 4, figure: '+24%', text: 'Previews this week: 23' }}
            />
            <RangeSlider
              label={t('chart.range')}
              labels={months}
              value={range}
              onChange={setRange}
            />
            <ChartAxis labels={months} />
          </Card>
          <div className="gallery-cards">
            <Card>
              <CardHeader title="Plan used" text="This month">
                <DropDown
                  label="Time"
                  options={periods}
                  value={period}
                  onChange={(event) => setPeriod(event.target.value)}
                />
              </CardHeader>
              <CardPanel>
                <ThickProgress label="Previews" value="65 of 100" share={0.65} />
                <ThickProgress label="Items" value="38 of 100" share={0.38} tone="pink" />
              </CardPanel>
            </Card>
            <Card>
              <CardHeader title="Top items" text="Most tried" />
              <PersonRow name="Cane sofa" figure="57%" share={0.57} fallback="sofa" />
              <PersonRow name="A very long item name that is cut" figure="84%" share={0.84} />
            </Card>
          </div>
          <Card>
            {(['measured', 'estimated', 'unknown'] as const).map((meaning) => (
              <TrustLabel key={meaning} meaning={meaning}>
                {t(`trust.${meaning}`)}
              </TrustLabel>
            ))}
            <TrustLabel meaning="yes">{t('answer.fits')}</TrustLabel>
            <TrustLabel meaning="unsure">{t('answer.unsure')}</TrustLabel>
            <TrustLabel meaning="no">{t('answer.doesntFit')}</TrustLabel>
            <ErrorNote>{t('service.down')}</ErrorNote>
          </Card>
          <TextField
            label="Message"
            placeholder="Write a message"
            value={message}
            onChange={(event) => setMessage(event.target.value)}
            action={
              <IconButton
                icon="send"
                label={t('ui.send')}
                className="ph-selected"
                disabled={!message.trim()}
              />
            }
          />
          <Skeleton height={120} />
        </div>
        <div className="gallery-column">
          {(['pink', 'peri', 'coral', 'orchid'] as const).map((tone) => (
            <GradientCard
              key={tone}
              tone={tone}
              title={tone === 'orchid' ? 'पीतल का दीया, हाथ से बना' : 'Cane Sofa, Three Seats'}
              text="₹42,000"
              date="22 Nov 2026"
              alert={
                <IconButton
                  small
                  icon="bell"
                  label={`Alert for ${tone}`}
                  selected={alert}
                  onClick={() => setAlert(!alert)}
                />
              }
              action={
                <Button className="ph-button-small">
                  {'Compare'}
                  <Icon name="arrowRight" side={20} />
                </Button>
              }
            />
          ))}
          <Button tone="pink">Delete my account</Button>
        </div>
      </div>
    </main>
  );
}
