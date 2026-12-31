import { radius, space, type ChartRange } from '@pehlook/tokens';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '../lib/text';
import {
  ActionMessage,
  BeforeAfter,
  AttachmentChip,
  Button,
  Card,
  ChartAxis,
  ChartLegend,
  Choice,
  DropDown,
  ErrorNote,
  ExpandingRow,
  GradientCard,
  IconButton,
  ButtonGroup,
  LineAreaChart,
  Logo,
  Message,
  MessageField,
  PersonRow,
  ProfileHeader,
  Question,
  RangeSlider,
  Screen,
  Skeleton,
  SubRow,
  Surface,
  Text,
  ThickProgress,
  TrustLabel,
} from '../ui';

const none = () => undefined;
const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul'];
const points = [220, 260, 250, 400, 330, 310, 420].map((value, i) => {
  const second = [380, 300, 320, 150, 290, 280, 440][i] ?? 0;
  return {
    label: months[i] ?? '',
    value,
    text: `₹${value}`,
    second: { value: second, text: `₹${second}` },
  };
});
const answers = [
  ['measured', 'trust.measured'],
  ['confirmed', 'trust.confirmedMaker'],
  ['confirmed', 'trust.confirmedShop'],
  ['estimated', 'trust.estimated'],
  ['unknown', 'trust.unknown'],
  ['yes', 'answer.fits'],
  ['yes', 'answer.works'],
  ['unsure', 'answer.unsure'],
  ['no', 'answer.doesntFit'],
  ['no', 'answer.wontWork'],
] as const;

export function Glass() {
  const { top, bottom } = useSafeAreaInsets();
  const [open, setOpen] = useState('safe');
  const [sub, setSub] = useState('edges');
  const [range, setRange] = useState<ChartRange>([2, 4]);
  const [period, setPeriod] = useState('month');
  const [time, setTime] = useState('last');
  const [text, setText] = useState('');
  const [alert, setAlert] = useState(false);
  const [asking, setAsking] = useState(false);
  const [share, setShare] = useState(0.5);
  const toggle = (row: string) => () => setOpen(open === row ? '' : row);
  return (
    <Screen style={{ paddingHorizontal: 0, paddingBottom: 0 }}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[
          styles.page,
          { paddingTop: top + space.margin, paddingBottom: bottom + space.bottom },
        ]}
      >
        <ProfileHeader
          name="Asha Verma"
          text="asha@example.com"
          search={{ label: 'Search', onPress: none }}
          alerts={{ label: 'Alerts, 2 new', onPress: none, dot: true }}
        />
        <View>
          <Text variant="display" role="heading">
            Choose a check
          </Text>
          <Text quiet>Tap a group to open it</Text>
        </View>
        <ExpandingRow title="Way Home" status="done" open={open === 'way'} onToggle={toggle('way')}>
          <SubRow icon="route" title="Front door" onPress={none} />
        </ExpandingRow>
        <ExpandingRow
          title="Safe at Home"
          status={{ percent: 75 }}
          open={open === 'safe'}
          onToggle={toggle('safe')}
        >
          <SubRow
            icon="ruler"
            title="Height"
            selected={sub === 'height'}
            onPress={() => setSub('height')}
          />
          <SubRow
            icon="edit"
            title="Sharp edges"
            selected={sub === 'edges'}
            onPress={() => setSub('edges')}
          />
          <SubRow icon="file" title="Small parts" onPress={none} disabled />
        </ExpandingRow>
        <ExpandingRow
          title="Parking Fit"
          status="locked"
          open={open === 'parking'}
          onToggle={toggle('parking')}
          disabled
        >
          <SubRow icon="car" title="Length" onPress={none} />
        </ExpandingRow>
        <Skeleton height={67} corner={radius.glass.row} />

        <Card style={styles.group}>
          {answers.map(([meaning, key]) => (
            <TrustLabel key={key} meaning={meaning}>
              {t(key)}
            </TrustLabel>
          ))}
        </Card>
        <ErrorNote>{t('service.down')}</ErrorNote>

        <Button onPress={none}>{t('app.continue')}</Button>
        <Button tone="white" onPress={none}>
          {t('app.tryAgain')}
        </Button>
        <Button tone="pink" onPress={() => setAsking(true)}>
          Delete my account
        </Button>
        <Button disabled onPress={none}>
          Switched off
        </Button>
        <ButtonGroup label="Example buttons">
          <IconButton icon="home" label="Selected" selected onPress={none} />
          <IconButton icon="insights" label="Not selected" onPress={none} />
          <IconButton icon="folder" label="Off" disabled onPress={none} />
          <Logo size={56} />
        </ButtonGroup>

        <View>
          <Text variant="display" role="heading" level={2}>
            Real Cost
          </Text>
          <Text quiet>What it costs to own, by month</Text>
        </View>
        <ChartLegend
          items={[
            { label: 'Power', tone: 'peri' },
            { label: 'Repairs', tone: 'coral' },
            { label: 'Selected', tone: 'pink' },
          ]}
        />
        <LineAreaChart
          points={points}
          range={range}
          callout={{ index: 3, figure: '₹400', text: 'Most expensive month' }}
        />
        <RangeSlider label={t('chart.range')} labels={months} value={range} onChange={setRange} />
        <ChartAxis points={points} />
        <Choice
          label={t('chart.range')}
          value={period}
          onChange={setPeriod}
          options={[
            { value: 'week', label: t('chart.week') },
            { value: 'month', label: t('chart.month') },
            { value: 'year', label: t('chart.year') },
          ]}
        />

        {(['pink', 'peri', 'coral', 'orchid'] as const).map((tone) => (
          <GradientCard
            key={tone}
            tone={tone}
            title={tone === 'orchid' ? 'पीतल का दीया, हाथ से बना' : 'Cane Sofa, Three Seats'}
            text="₹42,000 at Asha Furniture"
            date="22 Nov 2026"
            action={{ label: 'Compare', onPress: none }}
            alert={{ label: `Alert for ${tone}`, on: alert, onPress: () => setAlert(!alert) }}
          />
        ))}

        <BeforeAfter
          share={share}
          onChange={setShare}
          before={<Surface fill="peri" corner={0} />}
          after={<Surface fill="coral" corner={0} />}
        />

        <DropDown
          label="Time"
          value={time}
          onChange={setTime}
          options={[
            { value: 'last', label: 'Last month' },
            { value: 'this', label: 'This month' },
          ]}
        />
        <Card style={styles.group}>
          <ThickProgress label="Colour match" value="65 of 100" share={0.65} />
          <ThickProgress label="Budget used" value="38 of 100" share={0.38} tone="pink" />
          <ThickProgress label="Not started" value="0 of 100" share={0} />
          <PersonRow name="Cane sofa" figure="57%" share={0.57} fallback="sofa" />
          <PersonRow name="A very long name that has to be cut" figure="84%" share={0.84} />
        </Card>

        <Message name="Ravi" time="07:21 AM" text="Will it go through the lift?" />
        <Message sent name="You" time="07:34 AM" text="Yes, with 4 cm to spare." />
        <Message name="Pehlook" time="07:40 AM" text="Here is the check.">
          <ActionMessage
            text="Way Home for Cane Sofa"
            action={{ label: 'Open the check', onPress: none }}
          />
        </Message>
        <View style={styles.chips}>
          <AttachmentChip icon="photo" onPress={none}>
            Photo
          </AttachmentChip>
          <AttachmentChip icon="voice" onPress={none}>
            Voice
          </AttachmentChip>
          <AttachmentChip icon="link" onPress={none}>
            Link
          </AttachmentChip>
          <AttachmentChip icon="list" disabled onPress={none}>
            List
          </AttachmentChip>
        </View>
        <MessageField
          label="Message"
          placeholder="Ask anything"
          value={text}
          onChangeText={setText}
          onSend={() => setText('')}
        />
      </ScrollView>
      <Question
        open={asking}
        title="Delete this photo and the 3 previews made from it?"
        text="This can't be undone."
        safe={{ label: 'Keep them', onPress: () => setAsking(false) }}
        other={{ label: 'Delete', onPress: () => setAsking(false), deletes: true }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.row, paddingHorizontal: space.margin },
  group: { gap: space.row },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: space.button },
});
