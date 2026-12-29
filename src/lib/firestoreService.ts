import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_CHAPTERS,
  WRITING_STYLES,
  type AiSuggestion,
  type Chapter,
  type CitationReference,
  type ConsistencyCheck,
  type DefenseSession,
  type EvaluationSnapshot,
  type FigurePrompt,
  type FormatProfile,
  type ImprovementTask,
  type LibraryDocument,
  type ResearchProject,
  type Revision,
  type SystemProfile,
  type UserProfile,
  type WritingProfile,
} from '../types';

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function stripHtml(html: string): string {
  return html
    .replace(/<\/(p|div|h1|h2|h3|h4|li|blockquote)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('User must be signed in.');
  return uid;
}

// Users
export async function ensureUserProfile(
  email: string,
  displayName: string,
): Promise<UserProfile> {
  const uid = requireUid();
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }

  if (snap.exists()) {
    return snap.data() as UserProfile;
  }

  const profile: UserProfile = {
    ownerId: uid,
    email: email.slice(0, 200),
    displayName: (displayName || email.split('@')[0] || 'Researcher').slice(0, 120),
    institution: '',
    department: '',
    defaultCitationStyle: 'APA 7',
  };

  try {
    await setDoc(ref, {
      ...profile,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return profile;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserProfile(
  updates: Pick<UserProfile, 'displayName' | 'institution' | 'department' | 'defaultCitationStyle'>,
): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: updates.displayName.slice(0, 120),
      institution: updates.institution.slice(0, 200),
      department: updates.department.slice(0, 160),
      defaultCitationStyle: updates.defaultCitationStyle,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// Projects
export async function listProjects(): Promise<ResearchProject[]> {
  const uid = requireUid();
  try {
    const q = query(
      collection(db, 'projects'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ResearchProject, 'id'>) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'projects');
  }
}

export async function createProject(
  input: Pick<
    ResearchProject,
    'title' | 'subtitle' | 'researchType' | 'degreeProgram' | 'institution' | 'adviser' | 'academicYear' | 'citationStyle' | 'targetWordCount'
  >,
): Promise<ResearchProject> {
  const uid = requireUid();
  const projectId = makeId('proj');
  const defaultProfileId = makeId('wp');

  try {
    const projectRef = doc(db, 'projects', projectId);
    const projectData = {
      ownerId: uid,
      title: input.title.trim().slice(0, 240),
      subtitle: (input.subtitle ?? '').trim().slice(0, 320),
      researchType: input.researchType,
      degreeProgram: input.degreeProgram.trim().slice(0, 160),
      institution: input.institution.trim().slice(0, 200),
      adviser: (input.adviser ?? '').trim().slice(0, 160),
      academicYear: (input.academicYear ?? '').trim().slice(0, 40),
      status: 'Drafting' as const,
      citationStyle: input.citationStyle,
      customCitationNote: '',
      defaultWritingProfileId: defaultProfileId,
      abstract: '',
      problemStatement: '',
      objectives: '',
      scopeAndLimitations: '',
      targetWordCount: input.targetWordCount ?? 15000,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(projectRef, projectData);

    // Seed default 5 thesis chapters + 5 preset writing profiles in a single batch
    const batch = writeBatch(db);
    for (const ch of DEFAULT_CHAPTERS) {
      const chId = `chapter-${ch.order}`;
      const plain = stripHtml(ch.placeholderHtml);
      batch.set(doc(db, 'projects', projectId, 'chapters', chId), {
        ownerId: uid,
        projectId,
        order: ch.order,
        code: ch.code,
        title: ch.title,
        contentHtml: ch.placeholderHtml,
        plainText: plain,
        wordCount: countWords(plain),
        writingProfileOverrideId: '',
        status: 'Drafting',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    WRITING_STYLES.forEach((style, idx) => {
      const profileId = idx === 2 ? defaultProfileId : makeId('wp');
      batch.set(doc(db, 'projects', projectId, 'writingProfiles', profileId), {
        ownerId: uid,
        projectId,
        name: `${style.id} (Preset)`,
        baseStyle: style.id,
        formality: style.defaults.formality,
        sentenceLength: style.defaults.sentenceLength,
        vocabularyComplexity: style.defaults.vocabularyComplexity,
        technicalTerminology: style.defaults.technicalTerminology,
        paragraphLength: style.defaults.paragraphLength,
        perspective: style.defaults.perspective,
        notes: style.description,
        isDefault: idx === 2,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });

    await batch.commit();
    return { id: projectId, ...projectData } as unknown as ResearchProject;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `projects/${projectId}`);
  }
}

export async function updateProject(
  projectId: string,
  updates: Partial<
    Pick<
      ResearchProject,
      | 'title'
      | 'subtitle'
      | 'researchType'
      | 'degreeProgram'
      | 'institution'
      | 'adviser'
      | 'academicYear'
      | 'status'
      | 'citationStyle'
      | 'customCitationNote'
      | 'defaultWritingProfileId'
      | 'abstract'
      | 'problemStatement'
      | 'objectives'
      | 'scopeAndLimitations'
      | 'targetWordCount'
    >
  >,
): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProject(projectId: string): Promise<void> {
  const path = `projects/${projectId}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Generic scoped subcollection list helper
async function listSub<T>(projectId: string, subName: string, orderField = 'updatedAt', max = 100): Promise<T[]> {
  const uid = requireUid();
  const path = `projects/${projectId}/${subName}`;
  try {
    const q = query(
      collection(db, 'projects', projectId, subName),
      where('ownerId', '==', uid),
      orderBy(orderField, orderField === 'order' ? 'asc' : 'desc'),
      limit(max),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as object) }) as T);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export const listChapters = (projectId: string) => listSub<Chapter>(projectId, 'chapters', 'order', 30);
export const listRevisions = (projectId: string) => listSub<Revision>(projectId, 'revisions', 'createdAt', 100);
export const listDocuments = (projectId: string) => listSub<LibraryDocument>(projectId, 'documents', 'updatedAt', 100);
export const listSystemProfiles = (projectId: string) => listSub<SystemProfile>(projectId, 'systemProfiles', 'createdAt', 20);
export const listFormatProfiles = (projectId: string) => listSub<FormatProfile>(projectId, 'formatProfiles', 'createdAt', 20);
export const listConsistencyChecks = (projectId: string) => listSub<ConsistencyCheck>(projectId, 'consistencyChecks', 'createdAt', 25);
export const listEvaluations = (projectId: string) => listSub<EvaluationSnapshot>(projectId, 'evaluations', 'createdAt', 30);
export const listWritingProfiles = (projectId: string) => listSub<WritingProfile>(projectId, 'writingProfiles', 'createdAt', 50);
export const listAiSuggestions = (projectId: string) => listSub<AiSuggestion>(projectId, 'aiSuggestions', 'createdAt', 80);
export const listDefenseSessions = (projectId: string) => listSub<DefenseSession>(projectId, 'defenseSessions', 'updatedAt', 40);
export const listFigurePrompts = (projectId: string) => listSub<FigurePrompt>(projectId, 'figurePrompts', 'createdAt', 60);
export const listTasks = (projectId: string) => listSub<ImprovementTask>(projectId, 'tasks', 'updatedAt', 150);
export const listReferences = (projectId: string) => listSub<CitationReference>(projectId, 'references', 'updatedAt', 200);

// Chapters
export async function saveChapter(
  projectId: string,
  chapterId: string,
  updates: Partial<Pick<Chapter, 'title' | 'contentHtml' | 'plainText' | 'wordCount' | 'writingProfileOverrideId' | 'status' | 'code' | 'order'>>,
): Promise<void> {
  const path = `projects/${projectId}/chapters/${chapterId}`;
  try {
    await updateDoc(doc(db, 'projects', projectId, 'chapters', chapterId), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createRevision(
  projectId: string,
  input: Omit<Revision, 'id' | 'ownerId' | 'projectId' | 'createdAt'>,
): Promise<Revision> {
  const uid = requireUid();
  const id = makeId('rev');
  const path = `projects/${projectId}/revisions/${id}`;
  const data = {
    ownerId: uid,
    projectId,
    chapterId: input.chapterId,
    chapterTitle: input.chapterTitle.slice(0, 200),
    label: input.label.slice(0, 160),
    contentHtml: input.contentHtml.slice(0, 350000),
    wordCount: input.wordCount,
    authorName: input.authorName.slice(0, 120),
    createdAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'projects', projectId, 'revisions', id), data);
    return { id, ...data } as unknown as Revision;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSubDoc(projectId: string, subName: string, id: string): Promise<void> {
  const path = `projects/${projectId}/${subName}/${id}`;
  try {
    await deleteDoc(doc(db, 'projects', projectId, subName, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// Generic create/update helpers
export async function createSubDoc<T extends { id: string }>(
  projectId: string,
  subName: string,
  prefix: string,
  payload: Record<string, unknown>,
  includeUpdatedAt = true,
): Promise<T> {
  const uid = requireUid();
  const id = makeId(prefix);
  const path = `projects/${projectId}/${subName}/${id}`;
  const record: Record<string, unknown> = {
    ...payload,
    ownerId: uid,
    projectId,
    createdAt: serverTimestamp(),
    ...(includeUpdatedAt ? { updatedAt: serverTimestamp() } : {}),
  };
  try {
    await setDoc(doc(db, 'projects', projectId, subName, id), record);
    return { id, ...record } as unknown as T;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSubDoc(
  projectId: string,
  subName: string,
  id: string,
  updates: Record<string, unknown>,
): Promise<void> {
  const path = `projects/${projectId}/${subName}/${id}`;
  try {
    await updateDoc(doc(db, 'projects', projectId, subName, id), {
      ...updates,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function formatTimestamp(ts?: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  try {
    return ts.toDate().toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return 'Recent';
  }
}
