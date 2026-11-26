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

export interface ViewAcademicBackground extends AcademicBackgroundRecord {
  studentCode?: string | null;
  studentCurp?: string | null;
  schoolCct?: string | null;
  schoolName?: string | null;
  schoolFundingSource?: string | null;
  schoolOfferedLevel?: string | null;
  schoolMunicipality?: string | null;
  schoolState?: string | null;
  professionalDegree?: string | null;
}

export interface CreateAcademicBackgroundDto {
  studentId: number;
  schoolOfOriginId: number;
  professionalDegreeId?: number;
  average?: string;
}

export interface UpdateAcademicBackgroundDto {
  schoolOfOriginId?: number;
  professionalDegreeId?: number;
  average?: string;
}

export interface FindAcademicBackgroundsParams {
  fullName?: string;
  curp?: string;
  studentCode?: string;
  stateName?: string;
  municipalityName?: string;
  studentId?: number;
  searchTerm?: string;
  page?: number;
  limit?: number;
}
