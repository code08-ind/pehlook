import { color, space } from '@pehlook/tokens';
import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  ActionMessage,
  AttachmentChip,
  BottomBar,
  CameraScreen,
  ChartAxis,
  ChartLegend,
  Choice,
  DateHeader,
  DetailHeader,
  EventCard,
  ExpandingRow,
  FeatureCard,
  FilterChip,
  IconButton,
  LineAreaChart,
  Message,
  MessageField,
  ProfileHeader,
  ProfilePhoto,
  QuietCard,
  RangeSlider,
  RoundButton,
  Row,
  RowPanel,
  Screen,
  SmallButton,
  SubRow,
  SummarySheet,
  Tabs,
  Text,
  TimeSlot,
} from '../ui';

/**
 * The reference screens, rebuilt with their own words to compare with the pictures by overlay
 * (docs/08-UI-UX-Design.md section 16.1). Their photos and artwork are left out on purpose.
 */

const none = () => undefined;
const more = { label: 'More', onPress: none };

function R1Home() {
  return (
    <View style={styles.stone}>
      <View style={{ paddingTop: 60 }}>
        <View style={[styles.side, styles.between]}>
          <ProfilePhoto />
          <View style={styles.tight}>
            <RoundButton icon="search" label="Search" onPress={none} />
            <RoundButton icon="more" label="More" onPress={none} />
          </View>
        </View>
        <View style={styles.greeting}>
          <Text variant="heading" theme="lilac" quiet ink={color.lilac.quiet}>
            Hello, Anna
          </Text>
          <Text variant="display" theme="lilac">
            Your Custom Syllabus
          </Text>
        </View>
        <ScrollView horizontal contentContainerStyle={[styles.side, styles.tight]}>
          <SmallButton look="white" icon="filter" label="Filters" onPress={none} />
          {['Architecture', 'Housing Design', 'Building'].map((chip) => (
            <FilterChip key={chip} removeLabel={chip} onRemove={none}>
              {chip}
            </FilterChip>
          ))}
        </ScrollView>
        <View style={[styles.side, styles.list]}>
          <FeatureCard
            title="Spatial Aptitude"
            text="Visualization, transformation, and analysis of shapes in space."
            more={more}
            first={{ label: 'Pages', value: '24' }}
            second={{ label: 'Videos', value: '10' }}
            time="1,5 Hour"
            open={{ label: 'Open', onPress: none }}
          />
          <Row
            tone="rose"
            icon="edit"
            title="Engineering Graphics"
            text="Application of spatial reasoning to visualize mechanisms"
          />
        </View>
      </View>
      <View style={styles.bar}>
        <BottomBar selected="home" onSelect={none} />
      </View>
    </View>
  );
}

const week = [
  ['Mon', '11'],
  ['Tue', '11'],
  ['Wed', '12'],
  ['Thu', '13'],
  ['Fri', '14'],
  ['Sat', '15'],
  ['Sun', '16'],
] as const;

function R1Calendar() {
  return (
    <View style={styles.stone}>
      <View style={{ height: 44, backgroundColor: color.lilac.white }} />
      <DateHeader
        month="June, 2026"
        onMonth={none}
        add={{ label: 'Add', onPress: none }}
        days={week.map(([weekday, date]) => ({ key: weekday, weekday, date, label: weekday }))}
        selected="Fri"
        onSelect={none}
      />
      <View style={[styles.side, styles.slots]}>
        <TimeSlot hour="10" half="AM">
          <EventCard
            title="Theory Test"
            text="Covers main ideas and principles from the Design Theory topic."
            more={more}
            first={{ label: 'Room', value: '244' }}
            second={{ label: 'Points', value: '40' }}
            time="1 Hour"
          />
        </TimeSlot>
        <TimeSlot hour="11" half="AM">
          <QuietCard text="You Have 2 hours" strong="Free Time" />
        </TimeSlot>
      </View>
    </View>
  );
}

function R2Tasks() {
  return (
    <Screen style={{ paddingTop: 28, paddingBottom: 0 }}>
      <ProfileHeader
        name="Ethan Hall"
        text="e.hall@gmail.com"
        search={{ label: 'Search', onPress: none }}
        alerts={{ label: 'Alerts', onPress: none, dot: true }}
      />
      <View style={styles.taskTitle}>
        <Text variant="display">Choose a task</Text>
        <Text quiet>Make a choice to start</Text>
      </View>
      <View style={styles.list}>
        <ExpandingRow title="Listening Skills" status="done" open={false} onToggle={none}>
          {null}
        </ExpandingRow>
        <ExpandingRow title="Vocabulary Basics" status="done" open={false} onToggle={none}>
          {null}
        </ExpandingRow>
        <ExpandingRow title="Writing Practice" status={{ percent: 75 }} open onToggle={none}>
          <SubRow icon="bookmark" title="Simple Sentences" onPress={none} />
          <SubRow icon="mail" title="Writing an Email" onPress={none} />
          <SubRow icon="edit" title="Make sentences" selected onPress={none} />
          <SubRow icon="file" title="Short Story Writing" onPress={none} />
        </ExpandingRow>
        <ExpandingRow title="Speaking Practice" status="locked" open={false} onToggle={none}>
          {null}
        </ExpandingRow>
      </View>
    </Screen>
  );
}

function R2Chat() {
  const [text, setText] = useState('Got it, thanks');
  return (
    <Screen background="chat" style={{ paddingTop: 31, paddingBottom: 14 }}>
      <View style={styles.between}>
        <IconButton icon="back" label="Back" onPress={none} />
        <View style={styles.chatTitle}>
          <Text variant="title">Room Chat</Text>
          <Text variant="label" quiet ink={color.status.live}>
            67 People in chat
          </Text>
        </View>
        <IconButton icon="camera" label="Video" onPress={none} />
      </View>
      <View style={styles.chat}>
        <Message name="Anna M." time="07:21 AM" text="I'm glad to see everyone in class!" />
        <Message
          name="Anna M."
          time="07:23 AM"
          text="I have a proposal. Maybe we can do a quick quiz together later?"
        />
        <Message sent name="You" time="07:34 AM" text="Sure, absolutely! That sounds great!" />
        <Message
          sent
          name="You"
          time="07:34 AM"
          text="By the way, could you send me an invitation to the next English lesson?"
        />
        <Message name="Jake T." time="07:40 AM" text="Yes, of course! Here you go">
          <ActionMessage
            text={'Unlock Your\nEnglish Potential'}
            action={{ label: 'Join Now', onPress: none }}
          />
        </Message>
      </View>
      <View style={{ flex: 1 }} />
      <View style={styles.attachments}>
        <AttachmentChip icon="file" onPress={none}>
          Files
        </AttachmentChip>
        <AttachmentChip icon="photo" onPress={none}>
          Images
        </AttachmentChip>
        <AttachmentChip icon="voice" onPress={none}>
          Audio
        </AttachmentChip>
        <AttachmentChip icon="camera" onPress={none}>
          Video
        </AttachmentChip>
      </View>
      <MessageField label="Message" value={text} onChangeText={setText} onSend={none} />
    </Screen>
  );
}

function R1Detail() {
  return (
    <View style={styles.stone}>
      <View style={styles.detailTop} />
      <DetailHeader
        label="Lecture"
        title={'Spatial\nAptitude'}
        left={<RoundButton icon="arrowLeft" label="Back" onPress={none} />}
        right={
          <>
            <RoundButton icon="share" label="Share" onPress={none} />
            <RoundButton icon="more" label="More" onPress={none} />
          </>
        }
      />
      <View style={styles.detailTabs}>
        <Tabs
          label="Kind"
          value="videos"
          onChange={none}
          options={[
            { value: 'literature', label: 'Literature' },
            { value: 'videos', label: 'Videos' },
            { value: 'audio', label: 'Audio' },
          ]}
        />
      </View>
      <View style={styles.detailPanel}>
        <RowPanel>
          <Row
            icon="next"
            title="Perspective Basics"
            text="How depth and distance are represented"
            value="23:28"
          />
          <Row
            icon="next"
            title="Mental Folding Exercises"
            text="Train your ability to imagine folded shapes"
            value="15:48"
          />
          <Row
            icon="next"
            title="Spatial Logic in Design"
            text="Connecting geometry, structure, and form"
            value="12:16"
          />
          <Row
            icon="next"
            title="Design Theory"
            text="Connecting geometry, structure, and form"
            value="15:25"
          />
        </RowPanel>
      </View>
      <View style={styles.detailSheet}>
        <SummarySheet
          label="Your progress"
          figure="72%"
          text="Of the topic has been successfully covered."
          picture={<View />}
          action={{ icon: 'settings', label: 'Award', onPress: none }}
        />
      </View>
    </View>
  );
}

function R2Call() {
  return (
    <CameraScreen
      top={16}
      bottom={7}
      picture={<View style={styles.callPicture} />}
      title="Isabella Collins"
      text="Language Coach"
      left={{ icon: 'back', label: 'Back', onPress: none }}
      right={{ icon: 'comment', label: 'Chat', onPress: none }}
      controlsLabel="Call"
      controls={[
        { icon: 'camera', label: 'Video', onPress: none },
        { icon: 'voice', label: 'Sound', onPress: none },
        { icon: 'microphone', label: 'Microphone', onPress: none },
        { icon: 'close', label: 'End', onPress: none, red: true },
      ]}
    />
  );
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May'];
const lines = [
  [52, 78],
  [60, 56],
  [96, 30],
  [80, 55],
  [92, 110],
].map(([value = 0, second = 0], i) => ({
  label: months[i] ?? '',
  value,
  text: `${value}`,
  second: { value: second, text: `${second}` },
}));

function R3Chart() {
  return (
    <Screen style={{ paddingTop: 28, paddingBottom: 0 }}>
      <ProfileHeader
        name="Ethan Hall"
        text="e.hall@gmail.com"
        search={{ label: 'Search', onPress: none }}
        alerts={{ label: 'Alerts', onPress: none, dot: true }}
      />
      <View style={styles.taskTitle}>
        <Text variant="display">Performance Chart</Text>
        <Text quiet>Track results and watch your progress rise.</Text>
      </View>
      <View style={{ height: 14 }} />
      <ChartLegend
        items={[
          { label: 'Theory', tone: 'peri' },
          { label: 'Practice', tone: 'coral' },
          { label: 'Lexicon', tone: 'pink' },
        ]}
      />
      <View style={styles.chart}>
        <LineAreaChart
          points={lines}
          range={[1, 3]}
          height={292}
          callout={{ index: 2, figure: '+24%', text: 'Recent Lessons this week: 23' }}
        />
        <RangeSlider label="Months" labels={months} value={[1, 3]} onChange={none} />
        <ChartAxis points={lines} />
        <Choice
          label="Time"
          value="month"
          onChange={none}
          options={[
            { value: 'week', label: 'Week' },
            { value: 'month', label: 'Month' },
            { value: 'year', label: 'Year' },
          ]}
        />
      </View>
    </Screen>
  );
}

export const references: Record<string, () => ReactNode> = {
  'r1-home': R1Home,
  'r1-calendar': R1Calendar,
  'r1-detail': R1Detail,
  'r2-tasks': R2Tasks,
  'r2-chat': R2Chat,
  'r2-call': R2Call,
  'r3-chart': R3Chart,
};

const styles = StyleSheet.create({
  stone: { flex: 1, overflow: 'hidden', backgroundColor: color.lilac.stone },
  side: { paddingHorizontal: space.margin },
  between: { flexDirection: 'row', justifyContent: 'space-between' },
  tight: { flexDirection: 'row', gap: space.tight },
  greeting: { gap: 8, paddingHorizontal: 31, paddingTop: 28, paddingBottom: 32 },
  list: { gap: space.row, paddingTop: 14 },
  bar: { position: 'absolute', alignSelf: 'center', bottom: 22 },
  slots: { gap: space.margin, paddingTop: 12 },
  taskTitle: { gap: 3, paddingTop: 41, paddingBottom: 5 },
  chatTitle: { gap: 1, alignItems: 'center', justifyContent: 'center' },
  chat: { gap: space.button, paddingTop: 23 },
  detailTop: { height: 44, backgroundColor: color.lilac.light },
  detailTabs: {
    padding: space.margin,
    paddingTop: 15,
    paddingBottom: 20,
    backgroundColor: color.lilac.light,
  },
  detailPanel: { flex: 1, minHeight: 0, overflow: 'hidden', backgroundColor: color.lilac.light },
  detailSheet: { backgroundColor: color.lilac.main },
  callPicture: { flex: 1, backgroundColor: color.rose.main },
  chart: { gap: space.button, paddingTop: 42 },
  attachments: { flexDirection: 'row', justifyContent: 'space-between', paddingBottom: 12 },
});
