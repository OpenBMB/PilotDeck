import type { Dispatch, SetStateAction } from "react";

export type SaveStatus = "success" | "error" | null;

export type SettingsProject = {
  name: string;
  displayName?: string;
  fullPath?: string;
  path?: string;
};

export type SettingsProps = {
  onClose: () => void;
  projects?: SettingsProject[];
  section?: string;
};

export type SetState<T> = Dispatch<SetStateAction<T>>;
