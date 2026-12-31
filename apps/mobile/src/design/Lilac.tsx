import { color, radius, size, space } from '@pehlook/tokens';
import { useRef, useState, type ComponentRef } from 'react';
import { BlurTargetView } from 'expo-blur';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { t } from '../lib/text';
import {
  BlurTargetProvider,
  BottomBar,
  DateHeader,
  DetailHeader,
  EdgeFade,
  ErrorNote,
  EventCard,
  FeatureCard,
  FilterChip,
  Icon,
  ProfilePhoto,
  Question,
  QuietCard,
  RoundButton,
  Row,
  RowPanel,
  Skeleton,
  SmallButton,
  SummarySheet,
  Tabs,
  Text,
  TimeSlot,
  TrustLabel,
  type MainPage,
} from '../ui';

const none = () => undefined;
const more = { label: 'More', onPress: none };
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((weekday, i) => ({
  key: weekday,
  weekday,
  date: `${11 + i}`,
  label: `${weekday} ${11 + i}`,
}));

export function Lilac() {
  const { top, bottom } = useSafeAreaInsets();
  const behind = useRef<ComponentRef<typeof View>>(null);
  const [page, setPage] = useState<MainPage>('home');
  const [tab, setTab] = useState('checks');
  const [asking, setAsking] = useState(false);
  const [day, setDay] = useState('Fri');
  const [chips, setChips] = useState(['Sofas', 'Under ₹50,000', 'Asha Furniture']);
  return (
    <View style={styles.page}>
      <BlurTargetView ref={behind} style={StyleSheet.absoluteFill}>
        <ScrollView contentContainerStyle={{ paddingTop: top, paddingBottom: bottom + 110 }}>
          <View style={styles.section}>
            <View style={styles.top}>
              <ProfilePhoto />
              <View style={styles.pair}>
                <RoundButton icon="search" label="Search" onPress={none} />
                <RoundButton icon="more" label="More options" onPress={none} />
              </View>
            </View>
            <View style={styles.title}>
              <Text variant="heading" theme="lilac" quiet ink={color.lilac.quiet}>
                Hello, Anna
              </Text>
              <Text variant="display" theme="lilac" role="heading">
                Your Saved Looks
              </Text>
            </View>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            <SmallButton look="white" icon="filter" label="Filters" onPress={none} />
            {chips.map((chip) => (
              <FilterChip
                key={chip}
                removeLabel={`Remove ${chip}`}
                onRemove={() => setChips(chips.filter((other) => other !== chip))}
              >
                {chip}
              </FilterChip>
            ))}
          </ScrollView>
          <View style={styles.section}>
            <FeatureCard
              title="Cane Sofa"
              text="Three seats, in natural cane with a linen cushion."
              more={more}
              first={{ label: 'Previews', value: '24' }}
              second={{ label: 'Checks', value: '10' }}
              time="Today"
              picture={<Icon name="sofa" side={96} ink={color.lilac.quietOnCard} />}
              open={{ label: 'Open Cane Sofa', onPress: none }}
            />
            <Row
              tone="rose"
              icon="bookmark"
              title="Banarasi Saree"
              text="₹4,200 at Asha Textiles, saved this morning"
              onPress={none}
            />
            <Row
              tone="mint"
              icon="ruler"
              title="Induction Pan"
              text="Works with your hob"
              onPress={none}
            />
            <Row icon="shop" title="बनारसी साड़ी" text="आशा टेक्सटाइल्स पर ₹4,200" onPress={none} />
            <Skeleton height={281} corner={radius.lilac.card} theme="lilac" />
            <Skeleton height={64} corner={32} theme="lilac" />
            <ErrorNote theme="lilac">{t('service.down')}</ErrorNote>
            <View style={styles.labels}>
              <TrustLabel theme="lilac" meaning="measured">
                {t('trust.measured')}
              </TrustLabel>
              <TrustLabel theme="lilac" meaning="estimated">
                {t('trust.estimated')}
              </TrustLabel>
              <TrustLabel theme="lilac" meaning="no">
                {t('answer.doesntFit')}
              </TrustLabel>
            </View>
            <QuietCard text={t('home.empty')} strong="Scan your first item" />
          </View>

          <DetailHeader
            label="Furniture"
            title="Cane Sofa"
            left={<RoundButton icon="arrowLeft" label={t('ui.back')} onPress={none} />}
            right={
              <>
                <RoundButton icon="share" label="Share" onPress={() => setAsking(true)} />
                <RoundButton icon="more" label="More actions" onPress={none} disabled />
              </>
            }
            picture={<Icon name="sofa" side={120} ink={color.lilac.quietOnCard} />}
          />
          <View style={styles.tabs}>
            <Tabs
              label="Product"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'details', label: 'Details' },
                { value: 'checks', label: 'Checks' },
                { value: 'offers', label: 'Offers' },
              ]}
            />
          </View>
          <RowPanel>
            <Row
              icon="route"
              title="Way Home"
              text="Fits the lift and the front door"
              value="82 cm"
            />
            <Row icon="ruler" title="Width" text="Measured by you" value="190 cm" onPress={none} />
          </RowPanel>
          <SummarySheet
            label="Trust summary"
            figure="72%"
            text="Of the facts are measured or confirmed."
            picture={<Icon name="sofa" side={110} ink={color.lilac.quiet} />}
            action={{ icon: 'question', label: 'How this is worked out', onPress: none }}
          />

          <View style={styles.gap} />
          <DateHeader
            month="June, 2026"
            onMonth={none}
            add={{ label: 'Add a reminder', onPress: none }}
            days={days}
            selected={day}
            onSelect={setDay}
          />
          <View style={styles.section}>
            <TimeSlot hour="10" half="AM">
              <EventCard
                title="Reality Check"
                text="Compare the sofa with its preview."
                more={{ label: 'More for Reality Check', onPress: none }}
                first={{ label: 'Photos', value: '3' }}
                second={{ label: 'Points', value: '40' }}
                time="5 min"
              />
            </TimeSlot>
            <TimeSlot hour="11" half="AM">
              <QuietCard text="Nothing is due" strong="until Monday" />
            </TimeSlot>
            <TimeSlot hour="1" half="PM">
              <EventCard
                tone="lilac"
                title="Warranty ends"
                first={{ label: 'Days left', value: '30' }}
              />
            </TimeSlot>
          </View>
        </ScrollView>
        {top > 0 && <EdgeFade edge="top" height={top + 8} ink={color.lilac.stone} />}
        <EdgeFade
          edge="bottom"
          height={bottom + 22 + size.button + space.margin}
          ink={color.lilac.stone}
        />
      </BlurTargetView>
      <BlurTargetProvider value={behind}>
        <View style={[styles.bar, { bottom: bottom + 22 }]}>
          <BottomBar selected={page} onSelect={setPage} />
        </View>
      </BlurTargetProvider>
      <Question
        theme="lilac"
        open={asking}
        title="Share this sofa?"
        text="Anyone with the link can see it."
        safe={{ label: 'Not now', onPress: () => setAsking(false) }}
        other={{ label: 'Share', onPress: () => setAsking(false) }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.lilac.stone },
  section: { gap: space.row, padding: space.margin },
  top: { flexDirection: 'row', justifyContent: 'space-between' },
  pair: { flexDirection: 'row', gap: space.tight },
  title: { paddingHorizontal: space.margin, paddingTop: space.margin },
  chips: { gap: space.tight, paddingHorizontal: space.margin },
  tabs: { padding: space.margin, paddingTop: 0, backgroundColor: color.lilac.light },
  labels: { gap: 8, padding: 8 },
  gap: { height: 32 },
  bar: { position: 'absolute', alignSelf: 'center' },
});
