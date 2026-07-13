import type {
  AcademicBackgroundRecord,
  CreateAcademicBackgroundDto,
  SchoolOfOrigin,
} from '~/types/academic-background.types';
import type { ApiResponse } from '~/types/api.types';
import { apiClient } from '../api.client';

export const academicBackgroundService = {
  async getSchoolsOfOrigin(educationLevel: string): Promise<SchoolOfOrigin[]> {
    const query = new URLSearchParams({ educationLevel });
    const response = await apiClient.get<ApiResponse<SchoolOfOrigin[]>>(
      `/schools-of-origin/query?${query.toString()}`,
    );
    return response.data.data;
  },

  async findByStudentId(
    studentId: number,
  ): Promise<AcademicBackgroundRecord[]> {
    const response = await apiClient.get<
      ApiResponse<AcademicBackgroundRecord[]>
    >(`/student-academic-backgrounds/query?studentId=${studentId}`);
    return response.data.data;
  },

  async create(
    dto: CreateAcademicBackgroundDto,
  ): Promise<AcademicBackgroundRecord | undefined> {
    const response = await apiClient.post<
      ApiResponse<AcademicBackgroundRecord>
    >('/student-academic-backgrounds', dto);
    return response.data.data;
  },
};
