import { Request, Response } from 'express';
import * as fs from 'fs';
import * as path from 'path';
import puppeteer from 'puppeteer';
import { db, errorCodes, logger, sendResponseCustom, sendResponseError } from '../utils/util';
import { RabRepository } from '../repositories/RabRepository';
import { RabService } from '../services/RabService';
import { renderRabReport } from '../helpers/RabReportRenderer';
import { RabUser } from '../types/rab.types';

const rabService = new RabService(new RabRepository(db));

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
      const templatePath = path.join(__dirname, '../views/RAB_Report.html');
      if (!fs.existsSync(templatePath)) throw new Error('Template RAB tidak ditemukan');
      const html = renderRabReport(fs.readFileSync(templatePath, 'utf8'), rab);

      const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
      try {
        const page = await browser.newPage();
        await page.setContent(html, { waitUntil: 'networkidle0' });
        const pdf = await page.pdf({
          format: 'A4',
          printBackground: true,
          margin: { top: '12mm', right: '15mm', bottom: '14mm', left: '15mm' },
          displayHeaderFooter: true,
          headerTemplate: '<span></span>',
          footerTemplate:
            '<div style="font-size:7pt;color:#555;width:100%;padding:0 15mm;display:flex;justify-content:space-between;">' +
            '<span>PT CAHAYA MAS CEMERLANG — RENCANA ANGGARAN BIAYA</span>' +
            '<span>Halaman <span class="pageNumber"></span> dari <span class="totalPages"></span></span></div>',
        });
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
