import type React from "react";
import { FieldSpec, Issue, ValidationCtx } from '../types';
import { PathKey } from '../path';

export interface FieldProps {
  field: FieldSpec;
  path: PathKey[];
  value: unknown;
  onChange: (v: unknown) => void;
  errors: Issue[];
  ctx?: ValidationCtx;
  readOnly?: boolean;
  /** Renders a nested field (lists use it for their items). */
  renderField: (f: FieldSpec, path: PathKey[], value: unknown, onChange: (v: unknown) => void) => React.ReactNode;
}
