import axios, { type AxiosInstance } from 'axios';

const REQUEST_TIMEOUT_MS = 60_000;

export function createHttpClient(baseURL: string): AxiosInstance {
  return axios.create({
    baseURL,
    timeout: REQUEST_TIMEOUT_MS,
  });
}
