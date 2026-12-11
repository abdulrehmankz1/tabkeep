import { ActionButton, ActionButtonProps } from '../ui/ActionButton';

export type TactileButtonProps = ActionButtonProps;

export function TactileButton(props: TactileButtonProps) {
  return <ActionButton {...props} />;
}
