const mockDb: any = jest.fn();
const mockUpdate = jest.fn();
const mockFirst = jest.fn();

jest.mock('../utils/util', () => {
  const mockDbFactory: any = jest.fn();
  mockDbFactory.raw = jest.fn((value: any) => value);
  mockDbFactory.mockImplementation(() => mockDbFactory.userTable);

  return {
    logger: { error: jest.fn() },
    sendResponseCustom: jest.fn((res: any, data: any, statusCode = 200) => {
      res.status(statusCode).json({ success: true, ...data });
    }),
    sendResponseError: jest.fn((res: any, error: any) => {
      res.status(400).json({ success: false, message: error.message });
    }),
    errorCodes: {},
    createError: (message: string, code = 'E_BAD_REQUEST', detail: any = null) => {
      const error: any = new Error(message);
      error.code = code;
      error.detail = detail;
      return error;
    },
    validateParams: jest.fn(),
    validateParamsAll: jest.fn(),
    db: mockDbFactory,
  };
});

jest.mock('bcryptjs', () => ({
  genSalt: jest.fn().mockResolvedValue('salt'),
  hash: jest.fn().mockResolvedValue('new-hashed-password'),
  compare: jest.fn().mockResolvedValue(true),
}));

import AuthController from './AuthController';
import { validateParamsAll, db } from '../utils/util';

const mockedValidateParamsAll = validateParamsAll as jest.MockedFunction<typeof validateParamsAll>;
const mockedDb = db as jest.MockedFunction<typeof db>;

function responseDouble() {
  const response: any = {};
  response.status = jest.fn().mockReturnValue(response);
  response.json = jest.fn().mockReturnValue(response);
  return response;
}

describe('AuthController.handleChangePassword', () => {
  let controller: AuthController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new AuthController();

    mockUpdate.mockResolvedValue(1);
    mockFirst.mockResolvedValue({ id: 5, username: 'testuser' });

    mockedDb.mockImplementation(() => ({
      where: jest.fn(() => ({
        first: mockFirst,
        update: mockUpdate,
      })),
      update: mockUpdate,
    }));

    mockedValidateParamsAll.mockResolvedValue({ failed: false, message_en: '', message_id: '' } as any);
  });

  it('rejects request if user is not authenticated', async () => {
    const response = responseDouble();
    await controller.handleChangePassword(
      {
        body: { new_password: 'Password#123', confirm_password: 'Password#123' },
        user: undefined,
      },
      response
    );

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        message: 'User tidak terotentikasi',
      })
    );
  });

  it('rejects request if password confirmation does not match', async () => {
    const response = responseDouble();
    await controller.handleChangePassword(
      {
        body: { new_password: 'Password#123', confirm_password: 'DifferentPassword#123' },
        user: { user_id: 5 },
      },
      response
    );

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        message: 'Konfirmasi password tidak cocok',
      })
    );
  });

  it('rejects weak password that lacks symbol or number', async () => {
    const response = responseDouble();
    await controller.handleChangePassword(
      {
        body: { new_password: 'passwordonly', confirm_password: 'passwordonly' },
        user: { user_id: 5 },
      },
      response
    );

    expect(response.status).toHaveBeenCalledWith(400);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        message: expect.stringContaining('angka'),
      })
    );
  });

  it('successfully updates password and sets must_change_password=false for valid password', async () => {
    const response = responseDouble();
    await controller.handleChangePassword(
      {
        body: { new_password: 'ValidPassword#123', confirm_password: 'ValidPassword#123' },
        user: { user_id: 5 },
      },
      response
    );

    expect(mockUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        password: 'new-hashed-password',
        must_change_password: false,
      })
    );
    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.json).toHaveBeenCalledWith(
      expect.objectContaining({
        success: true,
        message: 'Password berhasil diperbarui',
      })
    );
  });
});

