import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  writeBatch,
  type Firestore,
} from "firebase/firestore";
import type { Exam, FocusPreset, StudyTask, Subject } from "@/types/study";

export type WorkspaceEntityCollection = "tasks" | "subjects" | "exams" | "presets";

/**
 * Syncs v2 workspace collections (tasks, subjects, exams, presets) to Firestore
 * subcollections, with automatic fallback to `users/{uid}.v2Workspace` when
 * custom subcollection rules have not yet been deployed to the Firebase project.
 */
export async function syncCollectionToCloud<T extends { id: string }>(
  db: Firestore,
  uid: string,
  collectionName: WorkspaceEntityCollection,
  items: T[]
): Promise<{ usedFallback: boolean }> {
  try {
    const colRef = collection(db, "users", uid, collectionName);
    const existingSnap = await getDocs(colRef);
    const existingIds = new Set(existingSnap.docs.map((d) => d.id));
    const nextIds = new Set(items.map((item) => item.id));

    const batch = writeBatch(db);
    existingIds.forEach((id) => {
      if (!nextIds.has(id)) {
        batch.delete(doc(colRef, id));
      }
    });
    items.forEach((item) => {
      batch.set(doc(colRef, item.id), item);
    });
    await batch.commit();
    return { usedFallback: false };
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === "permission-denied") {
      // Fallback: write safely inside `users/{uid}` document which is permitted by v1 rules.
      await setDoc(
        doc(db, "users", uid),
        {
          v2Workspace: {
            [collectionName]: items,
            updatedAt: Date.now(),
          },
        },
        { merge: true }
      );
      return { usedFallback: true };
    }
    throw error;
  }
}

export async function loadWorkspaceCollectionsFromCloud(
  db: Firestore,
  uid: string
): Promise<{
  tasks: StudyTask[];
  subjects: Subject[];
  exams: Exam[];
  presets: FocusPreset[];
  subcollectionsAvailable: boolean;
}> {
  try {
    const [tasksSnap, subjectsSnap, examsSnap, presetsSnap] = await Promise.all([
      getDocs(collection(db, "users", uid, "tasks")),
      getDocs(collection(db, "users", uid, "subjects")),
      getDocs(collection(db, "users", uid, "exams")),
      getDocs(collection(db, "users", uid, "presets")),
    ]);

    return {
      tasks: tasksSnap.docs.map((d) => d.data() as StudyTask),
      subjects: subjectsSnap.docs.map((d) => d.data() as Subject),
      exams: examsSnap.docs.map((d) => d.data() as Exam),
      presets: presetsSnap.docs.map((d) => d.data() as FocusPreset),
      subcollectionsAvailable: true,
    };
  } catch (error) {
    const code = (error as { code?: string })?.code;
    if (code === "permission-denied") {
      const userSnap = await getDoc(doc(db, "users", uid));
      const v2 = userSnap.exists()
        ? ((userSnap.data()?.v2Workspace as Record<string, unknown>) ?? {})
        : {};
      return {
        tasks: Array.isArray(v2.tasks) ? (v2.tasks as StudyTask[]) : [],
        subjects: Array.isArray(v2.subjects) ? (v2.subjects as Subject[]) : [],
        exams: Array.isArray(v2.exams) ? (v2.exams as Exam[]) : [],
        presets: Array.isArray(v2.presets) ? (v2.presets as FocusPreset[]) : [],
        subcollectionsAvailable: false,
      };
    }
    throw error;
  }
}
