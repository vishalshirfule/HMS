// Dialogs from the user menu: change your own password, and (admin) reset all records to sample data.
import {useState} from 'react';
import {Dialog, DialogHeader} from '@astryxdesign/core/Dialog';
import {FormLayout} from '@astryxdesign/core/FormLayout';
import {TextInput} from '@astryxdesign/core/TextInput';
import {Button} from '@astryxdesign/core/Button';
import {HStack} from '@astryxdesign/core/HStack';
import {VStack} from '@astryxdesign/core/VStack';
import {Banner} from '@astryxdesign/core/Banner';
import {Text} from '@astryxdesign/core/Text';
import {api} from '../lib/api';
import {useStore} from '../store';

type DialogProps = {isOpen: boolean; onOpenChange: (o: boolean) => void};

export function ChangePasswordDialog({isOpen, onOpenChange}: DialogProps) {
  const {notify} = useStore();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [isBusy, setIsBusy] = useState(false);

  const close = (o: boolean) => {
    if (!o) {
      setCurrent('');
      setNext('');
      setAgain('');
      setError('');
    }
    onOpenChange(o);
  };
  const mismatch = again.length > 0 && next !== again;
  const canSave = current && next.length >= 8 && next === again && !isBusy;

  const save = async () => {
    if (!canSave) return;
    setIsBusy(true);
    setError('');
    try {
      await api('/me/password', {method: 'POST', body: {current, next}});
      notify('Password changed. Other devices were signed out.');
      close(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not change the password');
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <Dialog isOpen={isOpen} onOpenChange={close} width={440} purpose="form">
      <VStack gap={4}>
        <DialogHeader title="Change password" subtitle="At least 8 characters." onOpenChange={close} />
        {error ? <Banner status="error" title={error} collapsible={false} /> : null}
        <FormLayout>
          <TextInput label="Current password" type="password" autoComplete="current-password" value={current} onChange={setCurrent} hasAutoFocus />
          <TextInput label="New password" type="password" autoComplete="new-password" value={next} onChange={setNext} />
          <TextInput
            label="New password again"
            type="password"
            autoComplete="new-password"
            value={again}
            onChange={setAgain}
            onEnter={save}
            status={mismatch ? {type: 'error', message: 'The passwords do not match'} : undefined}
          />
        </FormLayout>
        <HStack gap={2} hAlign="end">
          <Button label="Cancel" variant="ghost" onClick={() => close(false)} />
          <Button label="Change password" variant="primary" onClick={save} isDisabled={!canSave} />
        </HStack>
      </VStack>
    </Dialog>
  );
}

export function ConfirmResetDialog({isOpen, onOpenChange}: DialogProps) {
  const {reset} = useStore();
  const [isBusy, setIsBusy] = useState(false);
  const run = async () => {
    setIsBusy(true);
    await reset();
    setIsBusy(false);
    onOpenChange(false);
  };
  return (
    <Dialog isOpen={isOpen} onOpenChange={onOpenChange} width={480}>
      <VStack gap={4}>
        <DialogHeader title="Reset to sample data?" onOpenChange={onOpenChange} />
        <Text>
          Every patient, visit, admission, bill, claim, lab order and stock change is replaced with the sample hospital, dated today, for all users.
          User accounts and the activity log are kept. This cannot be undone.
        </Text>
        <HStack gap={2} hAlign="end">
          <Button label="Cancel" variant="ghost" onClick={() => onOpenChange(false)} />
          <Button label={isBusy ? 'Resetting…' : 'Reset all records'} variant="destructive" onClick={run} isDisabled={isBusy} />
        </HStack>
      </VStack>
    </Dialog>
  );
}
