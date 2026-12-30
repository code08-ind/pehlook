import {
  Button,
  ButtonGroup,
  Card,
  IconButton,
  LineAreaChart,
  Logo,
} from '@pehlook/design-system/web';
import { notFound } from 'next/navigation';

/** Every shared part in every state, for comparing with the design. Development only. */
export default function DesignPage() {
  if (process.env.NODE_ENV === 'production') notFound();
  const text = {
    group: 'Example buttons',
    save: 'Save it',
    off: 'Switched off',
    price: '₹42,000',
    hindi: 'पहले देखें, फिर ख़रीदें।',
    chart: 'Example chart',
  };
  const tones = ['pink', 'peri', 'coral', 'orchid'] as const;
  return (
    <main className="gallery">
      <Logo size={60} />
      <section>
        <ButtonGroup label={text.group}>
          <Button>{text.save}</Button>
          <Button tone="white">{text.save}</Button>
          <Button tone="pink">{text.save}</Button>
          <Button disabled>{text.off}</Button>
        </ButtonGroup>
      </section>
      <section>
        <ButtonGroup label={text.group}>
          <IconButton label={text.save} selected>
            {'1'}
          </IconButton>
          <IconButton label={text.save}>{'2'}</IconButton>
          <IconButton label={text.off} disabled>
            {'3'}
          </IconButton>
        </ButtonGroup>
      </section>
      <div className="gallery-cards">
        {tones.map((tone) => (
          <Card key={tone} tone={tone}>
            <p>{text.price}</p>
            <p lang="hi">{text.hindi}</p>
          </Card>
        ))}
        <Card>{text.price}</Card>
      </div>
      <div className="gallery-chart">
        <LineAreaChart
          label={text.chart}
          points={[12, 18, 15, 26, 22, 34, 40].map((value, i) => ({ label: `${i + 1}`, value }))}
        />
      </div>
    </main>
  );
}
