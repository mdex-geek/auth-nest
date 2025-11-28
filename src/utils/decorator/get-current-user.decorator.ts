import { createParamDecorator, ExecutionContext } from "@nestjs/common";
import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host";

export const GetCurrentUser = createParamDecorator(
    (data:string | undefined,context:ExecutionContext)=>{
        const request = context.switchToHttp().getRequest();
        if(!data)
            return request.user;
        else
            return request.user[data];
    }
)