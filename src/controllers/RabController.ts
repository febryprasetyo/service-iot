import { Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import puppeteer from 'puppeteer';
import { db, errorCodes, logger, sendResponseCustom, sendResponseError } from '../utils/util';
import { RabRepository } from '../repositories/RabRepository';
import { RabService } from '../services/RabService';
import { RabReportAssets, renderRabReport } from '../helpers/RabReportRenderer';
import { RabUser } from '../types/rab.types';

const rabService = new RabService(new RabRepository(db));

const VIEWS_DIR = path.join(__dirname, '../views');
let cachedAssets: RabReportAssets | null = null;

/** Letterhead and signature are embedded as data URIs so the PDF needs no network access. */
function loadReportAssets(): RabReportAssets {
  if (cachedAssets) return cachedAssets;
  const toDataUri = (file: string, mime: string) =>
    `data:${mime};base64,${fs.readFileSync(path.join(VIEWS_DIR, 'rab-assets', file)).toString('base64')}`;
  cachedAssets = { kop: toDataUri('kop-cmc.jpg', 'image/jpeg'), signature: toDataUri('ttd-direktur.png', 'image/png') };
  return cachedAssets;
}

const currentUser = (req: Request): RabUser => {
  const user = (req as any).user || {};
  return { user_id: Number(user.user_id), role_id: String(user.role_id) };
};

const handleError = (res: Response, error: any) => {
  if (!errorCodes[error?.code]) logger.error(error);
  return sendResponseError(res, error);
};

class RabController {
  // ---------- master items ----------
  async listMasterItems(req: Request, res: Response) {
    try {
      const data = await rabService.listMasterItems(req.query);
      return sendResponseCustom(res, { data, total: data.length });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async createMasterItem(req: Request, res: Response) {
    try {
      const data = await rabService.createMasterItem(req.body);
      return sendResponseCustom(res, { message: 'Master item berhasil dibuat', data });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async updateMasterItem(req: Request, res: Response) {
    try {
      const data = await rabService.updateMasterItem(Number(req.params.id), req.body);
      return sendResponseCustom(res, { message: 'Master item berhasil diperbarui', data });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async deleteMasterItem(req: Request, res: Response) {
    try {
      const result = await rabService.deleteMasterItem(Number(req.params.id));
      const message = result === 'deleted'
        ? 'Master item berhasil dihapus'
        : 'Master item sudah dipakai di RAB, jadi dinonaktifkan (tidak dihapus)';
      return sendResponseCustom(res, { message, data: { result } });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  // ---------- RAB ----------
  async list(req: Request, res: Response) {
    try {
      const { data, total } = await rabService.listRabs(req.query, currentUser(req));
      return sendResponseCustom(res, { data, total });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async detail(req: Request, res: Response) {
    try {
      const data = await rabService.getRab(req.params.id, currentUser(req));
      return sendResponseCustom(res, { data });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async create(req: Request, res: Response) {
    try {
      const data = await rabService.createRab(req.body, currentUser(req));
      return sendResponseCustom(res, { message: 'RAB berhasil dibuat', data });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async update(req: Request, res: Response) {
    try {
      const data = await rabService.updateRab(req.params.id, req.body, currentUser(req));
      return sendResponseCustom(res, { message: 'RAB berhasil diperbarui', data });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async delete(req: Request, res: Response) {
    try {
      await rabService.deleteRab(req.params.id, currentUser(req));
      return sendResponseCustom(res, { message: 'RAB berhasil dihapus' });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async submit(req: Request, res: Response) {
    try {
      const data = await rabService.submitRab(req.params.id, currentUser(req));
      return sendResponseCustom(res, { message: 'RAB berhasil diajukan', data });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async approve(req: Request, res: Response) {
    try {
      const data = await rabService.approveRab(req.params.id, currentUser(req));
      return sendResponseCustom(res, { message: 'RAB berhasil disetujui', data });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async reject(req: Request, res: Response) {
    try {
      const data = await rabService.rejectRab(req.params.id, req.body?.note, currentUser(req));
      return sendResponseCustom(res, { message: 'RAB ditolak', data });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async duplicate(req: Request, res: Response) {
    try {
      const data = await rabService.duplicateRab(req.params.id, currentUser(req));
      return sendResponseCustom(res, { message: 'RAB berhasil diduplikasi', data });
    } catch (error: any) {
      return handleError(res, error);
    }
  }

  async print(req: Request, res: Response) {
    try {
      const rab = await rabService.getRab(req.params.id, currentUser(req));
      const templatePath = path.join(VIEWS_DIR, 'RAB_Report.html');
      if (!fs.existsSync(templatePath)) throw new Error('Template RAB tidak ditemukan');
      const html = renderRabReport(fs.readFileSync(templatePath, 'utf8'), rab, loadReportAssets());

      const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
      try {
        const page = await browser.newPage();
        await page.setContent(html, { waitUntil: 'networkidle0' });
        // Page size and margins come from the template's @page rule (Legal, like the manual RAB).
        const pdf = await page.pdf({ printBackground: true, preferCSSPageSize: true });
        const filename = `RAB_${String(rab.rab_no).replace(/[^A-Za-z0-9]+/g, '-')}.pdf`;
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `attachment; filename=${filename}`);
        return res.send(Buffer.from(pdf));
      } finally {
        await browser.close();
      }
    } catch (error: any) {
      return handleError(res, error);
    }
  }
}

export default new RabController();
