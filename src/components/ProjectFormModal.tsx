import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { Project } from '@/src/storage/entities';
import { generateId, nowISO } from '@/src/storage/repository';
import { useI18n } from '@/src/i18n';
import { spacing } from '@/src/theme';
import { Button } from './Button';
import { Input } from './Input';
import { ModalSheet } from './ModalSheet';

interface ProjectFormModalProps {
  visible: boolean;
  project?: Project | null;
  onClose: () => void;
  onSave: (project: Project) => void;
}

export function ProjectFormModal({ visible, project, onClose, onSave }: ProjectFormModalProps) {
  const { t } = useI18n();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [deadline, setDeadline] = useState('');

  useEffect(() => {
    if (!visible) return;
    setTitle(project?.title ?? '');
    setDescription(project?.description ?? '');
    setDeadline(project?.deadline ?? '');
  }, [visible, project]);

  const save = () => {
    if (!title.trim()) return;
    const now = nowISO();
    onSave({
      id: project?.id ?? generateId(),
      title: title.trim(),
      description: description.trim() || undefined,
      deadline: deadline.trim() || undefined,
      status: project?.status ?? 'active',
      createdAt: project?.createdAt ?? now,
      updatedAt: now,
    });
  };

  return (
    <ModalSheet
      visible={visible}
      onClose={onClose}
      title={project ? t('projects.edit') : t('projects.new')}
    >
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Input
          label={t('projects.name')}
          value={title}
          onChangeText={setTitle}
          placeholder={t('projects.name')}
        />
        <Input
          label={t('projects.notes')}
          value={description}
          onChangeText={setDescription}
          placeholder={t('projects.notesPlaceholder')}
          multiline
          numberOfLines={3}
        />
        <Input
          label={t('projects.deadline')}
          value={deadline}
          onChangeText={setDeadline}
          placeholder="YYYY-MM-DD"
        />
        <View style={styles.footer}>
          <Button onPress={save} fullWidth>
            {t('common.save')}
          </Button>
          <Button variant="secondary" onPress={onClose} fullWidth>
            {t('common.cancel')}
          </Button>
        </View>
      </ScrollView>
    </ModalSheet>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flexGrow: 0,
    flexShrink: 1,
  },
  content: {
    gap: spacing.md,
    paddingBottom: spacing.sm,
  },
  footer: {
    gap: spacing.sm,
  },
});
