// Shared pieces for printable-style documents (prescription, discharge summary): hospital letterhead,
// labelled fields, and a clipboard helper. Used by the OPD and IPD screens.
import type {ReactNode} from 'react';
import {Heading} from '@astryxdesign/core/Heading';
import {Text} from '@astryxdesign/core/Text';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {StackItem} from '@astryxdesign/core/Stack';
import type {Hospital} from '../../lib/types';

/** Hospital letterhead shown at the top of every printable document. */
export function Letterhead({hosp, docTitle}: {hosp: Hospital; docTitle: string}) {
  return (
    <VStack gap={3}>
      <HStack gap={4} wrap="wrap" vAlign="start">
        <StackItem size="fill">
          <VStack gap={0.5}>
            <Heading level={2}>{hosp.name}</Heading>
            <Text type="supporting" color="secondary">
              {hosp.tag} · {hosp.addr}
            </Text>
          </VStack>
        </StackItem>
        <VStack gap={0.5} hAlign="end">
          <Text type="supporting" color="secondary">
            Phone {hosp.phone}
          </Text>
          <Text type="supporting" color="secondary">
            HFR ID {hosp.hfr} · GSTIN {hosp.gstin}
          </Text>
          <Text type="supporting" color="secondary">
            Reg. {hosp.reg}
          </Text>
        </VStack>
      </HStack>
      <Text type="label" weight="semibold">
        {docTitle}
      </Text>
    </VStack>
  );
}

/** A small caption above a value, for document bodies. */
export function DocField({label, children}: {label: string; children: ReactNode}) {
  return (
    <VStack gap={0.5}>
      <Text type="label" color="secondary">
        {label}
      </Text>
      <Text>{children}</Text>
    </VStack>
  );
}

/** Hospital letterhead as plain text lines, for "Copy text". */
export const letterheadText = (h: Hospital) => [h.name, `${h.tag} · ${h.addr}`, `Phone ${h.phone} · HFR ID ${h.hfr}`, ''];

/** Copies text; call it straight from a click handler so the browser allows it. */
export async function copyText(text: string, notify: (m: string) => void, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    notify(`${what} copied to the clipboard`);
  } catch {
    notify('Could not copy: this browser blocked clipboard access');
  }
}
