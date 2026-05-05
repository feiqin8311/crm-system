import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Res } from '@nestjs/common';
import { ResourcesService } from '../services/resources.service';

@Controller()
export class ResourcesController {
  constructor(private readonly resourcesService: ResourcesService) {}

  @Get('products/options')
  productOptions() {
    return this.resourcesService.findProductOptions();
  }

  @Get(':resource/export')
  async exportResource(@Param('resource') resource: string, @Query() query: Record<string, string>, @Res() res: any) {
    const output = await this.resourcesService.export(resource, query.format || 'csv', query);
    res.setHeader('Content-Type', output.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${output.filename}"`);
    return res.send(output.buffer);
  }

  @Get(':resource/:id')
  findOne(@Param('resource') resource: string, @Param('id') id: string) {
    return this.resourcesService.findOne(resource, id);
  }

  @Get(':resource')
  findMany(@Param('resource') resource: string, @Query() query: Record<string, string>) {
    return this.resourcesService.findMany(resource, query);
  }

  @Post(':resource')
  create(@Param('resource') resource: string, @Body() payload: Record<string, unknown>) {
    return this.resourcesService.create(resource, payload);
  }

  @Patch(':resource/:id')
  update(@Param('resource') resource: string, @Param('id') id: string, @Body() payload: Record<string, unknown>) {
    return this.resourcesService.update(resource, id, payload);
  }

  @Delete(':resource/:id')
  remove(@Param('resource') resource: string, @Param('id') id: string) {
    return this.resourcesService.remove(resource, id);
  }
}
