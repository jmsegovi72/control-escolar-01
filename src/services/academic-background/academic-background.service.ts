import type {
  AcademicBackgroundRecord,
  CreateAcademicBackgroundDto,
  FindAcademicBackgroundsParams,
  SchoolOfOrigin,
  UpdateAcademicBackgroundDto,
  ViewAcademicBackground,
} from '~/types/academic-background.types';
import type { ApiResponse } from '~/types/api.types';
import { apiClient } from '../api.client';

export const academicBackgroundService = {
  async findMany(
    params: FindAcademicBackgroundsParams = {},
  ): Promise<ApiResponse<AcademicBackgroundRecord[]>> {
    const query = new URLSearchParams();
    if (params.fullName) query.set('fullName', params.fullName);
    if (params.curp) query.set('curp', params.curp);
    if (params.studentCode) query.set('studentCode', params.studentCode);
    if (params.stateName) query.set('stateName', params.stateName);
    if (params.municipalityName) {
      query.set('municipalityName', params.municipalityName);
    }
    if (params.studentId) query.set('studentId', String(params.studentId));
    if (params.searchTerm) query.set('searchTerm', params.searchTerm);
    if (params.page) query.set('page', String(params.page));
    if (params.limit !== undefined) query.set('limit', String(params.limit));

    const response = await apiClient.get<
      ApiResponse<AcademicBackgroundRecord[]>
    >(`/student-academic-backgrounds/query?${query.toString()}`);
    return response.data;
  },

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

  async findOne(id: number): Promise<ViewAcademicBackground> {
    const response = await apiClient.get<ApiResponse<ViewAcademicBackground>>(
      `/student-academic-backgrounds/${id}?light=true`,
    );
    return response.data.data;
  },

  async findDetail(search: string): Promise<ViewAcademicBackground | null> {
    const response = await apiClient.get<
      ApiResponse<ViewAcademicBackground | null>
    >(`/student-academic-backgrounds/${encodeURIComponent(search)}`);
    return response.data.data;
  },

  async update(id: number, dto: UpdateAcademicBackgroundDto): Promise<void> {
    await apiClient.patch<ApiResponse<AcademicBackgroundRecord>>(
      `/student-academic-backgrounds/${id}`,
      dto,
    );
  },
};
