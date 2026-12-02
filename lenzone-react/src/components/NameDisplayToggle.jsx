import React from 'react';
import { useNameDisplay } from '../context/NameDisplayContext';
import { Segmented } from './ui';

// Text-labelled segmented control (lives in the settings menu) so it's clear on a phone, where
// icon tooltips never show.
export default function NameDisplayToggle() {
  const { mode: activeMode, setMode } = useNameDisplay();
  return (
    <Segmented ariaLabel="Name display" size="sm" value={activeMode} onChange={setMode}
      options={[{ value: 'teams', label: 'Team names' }, { value: 'managers', label: 'Real names' }]} />
  );
}
