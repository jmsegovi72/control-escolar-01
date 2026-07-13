export interface SchoolOfOrigin {
  id: number;
  cct?: string | null;
  schoolName: string;
  fundingSource?: string | null;
  educationLevel: string;
  municipalityName?: string | null;
  stateName?: string | null;
}

export interface AcademicBackgroundRecord {
  id: number;
  studentId: number;
  schoolOfOriginId?: number | null;
  professionalDegreeId?: number | null;
  average?: string | null;
  studentFullName?: string | null;
}

export interface CreateAcademicBackgroundDto {
  studentId: number;
  schoolOfOriginId: number;
  professionalDegreeId?: number;
  average?: string;
}
