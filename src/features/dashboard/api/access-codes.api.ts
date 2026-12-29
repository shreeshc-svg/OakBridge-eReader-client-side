import { apiClient } from '../../../config/axios.config';

export interface AccessCodeRow {
     id: string;
     code: string;
     book_id: string;
     book_title: string;
     label: string | null;
     batch: string | null;
     assigned_email: string | null;
     max_uses: number;
     used_count: number;
     expires_at: string | null;
     is_active: boolean;
     created_at: string;
}

export interface AccessCodeRedemption {
     id: string;
     user_id: string;
     username: string;
     email: string;
     ip_address: string | null;
     redeemed_at: string;
}

export interface AccessCodeDetail extends AccessCodeRow {
     redemptions: AccessCodeRedemption[];
}

export interface AccessCodeBatch {
     batch: string | null;
     book_id: string;
     book_title: string;
     codes: number;
     redeemed: number;
}

export interface CreateCodesPayload {
     book_id: string;
     quantity: number;
     max_uses?: number;
     expires_at?: string | null;
     label?: string;
     batch?: string;
     prefix?: string;
     /** One single-use code per address, usable only by that account. */
     emails?: string[];
}

export const access_codes_api = {
     list: async (params: {
          book_id?: string;
          batch?: string;
          search?: string;
          status?: string;
          page?: number;
          limit?: number;
     }) => {
          const response = await apiClient.get<{
               success: boolean;
               data: { codes: AccessCodeRow[]; total: number; page: number; limit: number };
          }>('/access-codes', { params });
          return response.data.data;
     },

     batches: async () => {
          const response = await apiClient.get<{ success: boolean; data: AccessCodeBatch[] }>(
               '/access-codes/batches'
          );
          return response.data.data;
     },

     detail: async (id: string) => {
          const response = await apiClient.get<{ success: boolean; data: AccessCodeDetail }>(
               `/access-codes/${id}`
          );
          return response.data.data;
     },

     create: async (payload: CreateCodesPayload) => {
          const response = await apiClient.post<{
               success: boolean;
               message: string;
               data: {
                    book: { id: string; title: string };
                    codes: { id: string; code: string; assigned_email: string | null }[];
               };
          }>('/access-codes', payload);
          return response.data;
     },

     update: async (
          id: string,
          payload: {
               is_active?: boolean;
               expires_at?: string | null;
               max_uses?: number;
               label?: string;
               assigned_email?: string | null;
          }
     ) => {
          const response = await apiClient.patch<{ success: boolean; message: string }>(
               `/access-codes/${id}`,
               payload
          );
          return response.data;
     },

     remove: async (id: string) => {
          const response = await apiClient.delete<{ success: boolean; message: string }>(
               `/access-codes/${id}`
          );
          return response.data;
     },

     removeMany: async (ids: string[]) => {
          const response = await apiClient.post<{
               success: boolean;
               message: string;
               data: { deleted: number; skipped: number };
          }>('/access-codes/delete-many', { ids });
          return response.data;
     },
};
