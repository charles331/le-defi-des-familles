import React from 'react';
import { AVATARS } from '../data/avatars';
import { ActiveQuestionBonus, Player, Question } from '../types';

const LETTERS = ['A', 'B', 'C', 'D'];

/**
 * Où en est l'aide d'un ami, en une phrase, pour la carte comme pour la tablette (ADR 0020).
 * `viewerId` est l'ami lui-même ; `hidesOption` tait le texte d'une option que l'écran masque.
 */
export function friendHelpText(
  bonus: ActiveQuestionBonus,
  question: Pick<Question, 'format' | 'options'>,
  players: readonly Player[],
  { viewerId, hidesOption = false }: { viewerId?: string; hidesOption?: boolean } = {},
): string {
  const name = (id: string | undefined) => players.find(player => player.id === id)?.name;
  const helper = name(bonus.helperId) ?? 'Un ami';
  const asker = name(bonus.playerId) ?? 'Un joueur';
  const isHelper = viewerId !== undefined && viewerId === bonus.helperId;
  const isLocal = bonus.helperId?.startsWith('local_');
  if (question.format === 'open' || isLocal) {
    return isHelper
      ? `🤝 ${asker} vous appelle à l’aide : conseillez à voix haute !`
      : `🤝 ${helper} aide ${asker}, à voix haute.`;
  }
  const { advice } = bonus;
  if (typeof advice !== 'number') {
    return isHelper
      ? `🤝 ${asker} vous appelle à l’aide : touchez votre réponse.`
      : `🤝 ${helper} réfléchit pour aider ${asker}…`;
  }
  const choice = question.format === 'boolean'
    ? question.options[advice]
    : hidesOption ? LETTERS[advice] : `${LETTERS[advice]}, ${question.options[advice]}`;
  return isHelper
    ? `🤝 Votre conseil : ${choice}. ${asker} décide.`
    : `🤝 ${helper} conseille : ${choice}. ${asker} décide.`;
}

/** Le bonus dans l'inventaire : on touche directement l'ami qu'on appelle. */
export const FriendPicker: React.FC<{
  count: number;
  helpers: readonly Player[];
  onPick: (helperId: string) => void;
}> = ({ count, helpers, onPick }) => (
  <div className="space-y-2 rounded-xl border-2 border-emerald-300 bg-emerald-50 p-3 dark:border-emerald-800 dark:bg-emerald-950/40">
    <div className="flex items-center gap-3">
      <span className="text-2xl">🤝</span>
      <span className="min-w-0">
        <span className="block text-sm font-black text-emerald-900 dark:text-emerald-100">L’aide d’un ami × {count}</span>
        <span className="block text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">Un conseil, et vous décidez. Le chrono repart.</span>
      </span>
    </div>
    <div className="grid grid-cols-2 gap-2">
      {helpers.map(helper => (
        <button
          key={helper.id}
          type="button"
          onClick={() => onPick(helper.id)}
          className="tap-target flex min-w-0 items-center gap-2 rounded-xl bg-emerald-700 px-3 py-2 text-sm font-black text-white hover:bg-emerald-600"
        >
          <span aria-hidden="true">{AVATARS.find(avatar => avatar.id === helper.avatarId)?.emoji || '🦁'}</span>
          <span className="truncate">{helper.name}</span>
        </button>
      ))}
    </div>
  </div>
);
