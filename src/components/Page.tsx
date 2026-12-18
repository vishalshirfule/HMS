// The frame every page uses: a header row (title, subtitle, actions) above scrolling content.
import type {ReactNode} from 'react';
import {Layout, LayoutHeader, LayoutContent} from '@astryxdesign/core/Layout';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {Card} from '@astryxdesign/core/Card';

export function Page({title, subtitle, actions, children}: {title: string; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode}) {
  return (
    <Layout
      height="fill"
      header={
        <LayoutHeader hasDivider padding={6}>
          <HStack gap={4} vAlign="center" wrap="wrap">
            <StackItem size="fill">
              <VStack gap={1}>
                <Heading level={1}>{title}</Heading>
                {subtitle ? <Text color="secondary">{subtitle}</Text> : null}
              </VStack>
            </StackItem>
            {actions ? (
              <HStack gap={2} vAlign="center" wrap="wrap">
                {actions}
              </HStack>
            ) : null}
          </HStack>
        </LayoutHeader>
      }
      content={
        <LayoutContent padding={6}>
          <VStack gap={6}>{children}</VStack>
        </LayoutContent>
      }
    />
  );
}

/** A headline figure: label, big value, and a supporting line. */
export function Stat({label, value, note, tone}: {label: string; value: ReactNode; note?: ReactNode; tone?: 'accent' | 'secondary'}) {
  return (
    <Card>
      <VStack gap={1}>
        <Text type="label" color="secondary">
          {label}
        </Text>
        <Text type="display-3" color={tone === 'accent' ? 'accent' : 'primary'} hasTabularNumbers>
          {value}
        </Text>
        {note ? (
          <Text type="supporting" color="secondary">
            {note}
          </Text>
        ) : null}
      </VStack>
    </Card>
  );
}

/** A titled block of page content. */
export function Panel({title, actions, children}: {title: string; actions?: ReactNode; children: ReactNode}) {
  return (
    <Card>
      <VStack gap={4}>
        <HStack gap={2} vAlign="center" wrap="wrap">
          <StackItem size="fill">
            <Heading level={2}>{title}</Heading>
          </StackItem>
          {actions}
        </HStack>
        {children}
      </VStack>
    </Card>
  );
}
