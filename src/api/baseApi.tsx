import axios, { AxiosResponse, AxiosError } from "axios";
import { buildAuthorizationHeader } from "../utils/tokenUtils";

export const GetHeader = (
  token?: string,
  options?: { includeContentType?: boolean },
): Record<string, string> => {
  const headers: Record<string, string> = {
    Accept: "application/json, text/plain, */*",
  };

  if (options?.includeContentType) {
    headers["Content-Type"] = "application/json; charset=utf-8";
  }

  const authorization = buildAuthorizationHeader(token);
  if (authorization) {
    headers["Authorization"] = authorization;
  }

  return headers;
};

//Hàm xử lý lỗi tập trung
const HandleError = (error: AxiosError | any) => {
  if (error.response) {
    console.error("[API Lỗi]", error.response.status, error.response.data);
  } else {
    console.error("[API Network Error]", error.message);
  }
  throw error;
};

/// Chuan hoa method

interface IApiService {
  GET: (
    url: string,
    token?: string,
    timeout?: number,
  ) => Promise<AxiosResponse<any> | any>;
  POST: (
    url: string,
    data: unknown,
    token?: string,
    timeout?: number,
  ) => Promise<AxiosResponse<any> | any>;
}
const ApiService: IApiService = {
  GET: (url: string, token?: string, timeout?: number) => {
    return axios
      .get(url, {
        headers: GetHeader(token),
        timeout: timeout,
      })
      .catch(HandleError);
  },
  POST: (url: string, data: any, token?: string, timeout?: number) => {
    return axios
      .post(url, data, {
        headers: GetHeader(token, { includeContentType: true }),
        timeout: timeout,
      })
      .catch(HandleError);
  },
};
export default ApiService;
